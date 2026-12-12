"""Private Connect router only: isolated DB and synthetic signed subjects."""
import json
import os
import secrets
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from .connect import PREFIX, router

KEY = "artist-byron"
BINDINGS = {KEY: {"subject": "auth0|test-artist", "wikidata": "Q123"}}
BOOKING = {"feeCents": 74599, "details": "TEST SET", "dates": {"2028-07-12": "available", "2028-07-14": "busy"}}


class ConnectTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "nested" / "test.sqlite3"
        config = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db),
                                        "SYNQ_VERIFIED_PARTNERS": json.dumps(BINDINGS),
                                        "NIBIRU_CONTRACT_ORGANIZATIONS": '{"auth0|a":"north","auth0|b":"north"}'})
        config.start()
        self.addCleanup(config.stop)
        self.app = FastAPI()
        self.app.include_router(router)

        @self.app.post("/fixture/{subject}")
        def fixture(subject: str, request: Request):
            request.session["sub"] = subject
            return {}
        self.app.add_middleware(SessionMiddleware, secret_key="test-key")
        self.artist = self.login("auth0|test-artist")
        self.a, self.b = self.login("auth0|a"), self.login("auth0|b")
        self.viewer = self.directory(self.a)["viewer"]
        self.owner = self.directory(self.artist)["viewer"]

    def login(self, subject=None):
        client = TestClient(self.app, base_url="https://testserver", headers={"Origin": "https://testserver"})
        self.addCleanup(client.close)
        if subject:
            client.post("/fixture/" + subject)
        return client

    def directory(self, client):
        response = client.get(PREFIX + "/directory")
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(response.headers["vary"], "Cookie")
        self.assertNotIn("auth0|", response.text)
        return response.json()

    def publish(self, booking=BOOKING, revision=None):
        result = self.artist.post(PREFIX + "/profile", json={
            "viewer": self.owner, "partnerId": KEY, "revision": revision, "booking": booking})
        self.assertEqual(result.status_code, 200, result.text)
        entries = result.json()["published"]
        return entries[0]["revision"] if entries else None

    def message(self, revision, **kwargs):
        return {"viewer": self.viewer, "partnerId": KEY, "revision": revision, "message": "Test message",
                "requestId": secrets.token_urlsafe(24), **kwargs}

    def inbox(self, client):
        response = client.get(PREFIX + "/inbox")
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("auth0|", response.text)
        return response.json()["threads"]

    def test_denies_anonymous_demo_and_wrong_origin_without_writes(self):
        stranger = self.login()
        self.assertEqual(self.directory(self.a)["published"], [])
        self.assertEqual(self.inbox(self.a), [])
        for path in ("/directory", "/inbox"):
            self.assertEqual(stranger.get(PREFIX + path, headers={"x-test": "auth0|a"}).status_code, 401)
            self.assertEqual(self.a.get(PREFIX + path, headers={"origin": "https://other.invalid"}).status_code, 403)
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.assertEqual(self.a.get(PREFIX + "/inbox").status_code, 403)
            self.assertEqual(self.artist.post(PREFIX + "/profile", json={
                "viewer": self.owner, "partnerId": KEY, "booking": BOOKING, "revision": None}).status_code, 403)
            self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message("x" * 24)).status_code, 403)
        self.assertFalse(self.db.parent.exists())

    def test_trusted_origin_required_for_writes(self):
        body = {"viewer": self.owner, "partnerId": KEY, "revision": None, "booking": BOOKING}
        for origin in ("null", "https://other.invalid", "http://testserver"):
            self.assertEqual(self.artist.post(PREFIX + "/profile", headers={"origin": origin}, json=body).status_code, 403)
        del self.artist.headers["Origin"]
        self.assertEqual(self.artist.post(PREFIX + "/profile", json=body).status_code, 403)
        self.assertEqual(self.artist.post(PREFIX + "/profile", headers={"origin": "https://testserver",
                         "content-type": "text/plain"}, content=json.dumps(body)).status_code, 415)
        self.assertFalse(self.db.parent.exists())

    def test_verified_owner_only_and_no_guessed_availability(self):
        post = {"viewer": self.viewer, "partnerId": KEY, "booking": BOOKING, "revision": None}
        self.assertEqual(self.a.post(PREFIX + "/profile", json=post).status_code, 403)
        self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message("x" * 24)).status_code, 409)
        revision = self.publish()
        directory = self.directory(self.a)
        self.assertEqual(directory["own"], [])
        visible = directory["published"][0]
        self.assertEqual(visible["booking"], BOOKING)
        self.assertEqual(visible["liveId"], "wd-Q123")
        self.assertNotIn("2028-07-13", visible["booking"]["dates"])
        self.assertNotIn(self.owner, str(visible))
        self.assertEqual(self.artist.post(PREFIX + "/profile", json={**post, "viewer": self.owner}).status_code, 409)
        self.assertEqual(self.artist.post(PREFIX + "/messages", json=self.message(revision, viewer=self.owner)).status_code, 403)
        self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message(revision, viewer=self.owner)).status_code, 409)
        newer = self.publish({**BOOKING, "feeCents": 0}, revision)
        self.assertNotEqual(newer, revision)
        self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message(revision)).status_code, 409)
        self.publish(None, newer)
        self.assertEqual(self.directory(self.a)["published"], [])

    def test_two_way_thread_not_organization_or_email(self):
        rev = self.publish()
        body = self.message(rev)
        sent = self.a.post(PREFIX + "/messages", json=body)
        self.assertEqual(sent.status_code, 200, sent.text)
        self.assertEqual(self.a.post(PREFIX + "/messages", json=body).json(), sent.json())
        self.assertEqual(self.a.post(PREFIX + "/messages", json={**body, "message": "changed"}).status_code, 409)
        self.assertEqual(self.inbox(self.b), [])
        self.assertEqual(self.inbox(self.artist)[0]["messages"][0]["mine"], False)
        thread = sent.json()["threadId"]
        wrong = self.message(rev, threadId=thread, viewer=self.directory(self.b)["viewer"])
        self.assertEqual(self.b.post(PREFIX + "/messages", json=wrong).status_code, 404)
        reply = self.message(rev, threadId=thread, viewer=self.owner, message="Reply")
        self.assertEqual(self.artist.post(PREFIX + "/messages", json=reply).status_code, 200)
        history = self.inbox(self.a)[0]["messages"]
        self.assertEqual([(m["text"], m["mine"]) for m in history], [("Test message", True), ("Reply", False)])
        self.assertEqual(self.inbox(self.b), [])
        self.publish(None, rev)
        self.assertIsNone(self.inbox(self.a)[0]["revision"])
        self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message(rev, threadId=thread)).status_code, 409)

    def test_reassignment_and_membership_change_never_inherit_messages(self):
        rev = self.publish()
        self.a.post(PREFIX + "/messages", json=self.message(rev))
        with patch.dict(os.environ, {"NIBIRU_CONTRACT_ORGANIZATIONS": '{"auth0|a":"south"}'}):
            self.assertEqual(self.inbox(self.a), [])
            self.assertNotEqual(self.directory(self.a)["viewer"], self.viewer)
        with patch.dict(os.environ, {"SYNQ_VERIFIED_PARTNERS": json.dumps({KEY: {"subject": "auth0|b"}})}):
            self.assertEqual(self.inbox(self.b), [])
            self.assertEqual(self.inbox(self.artist), [])
            self.assertEqual(self.directory(self.a)["published"], [])
            self.assertIsNone(self.inbox(self.a)[0]["revision"])
            self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message(rev)).status_code, 409)

    def test_validation_fails_closed(self):
        for value in ({"feeCents": -1}, {"feeCents": 2.5}, {"feeCents": True}, {"dates": {"2028-02-31": "busy"}},
                      {"dates": {"2028-05-01": "maybe"}}, {"email": "not submitted"}):
            result = self.artist.post(PREFIX + "/profile", json={
                "viewer": self.owner, "partnerId": KEY, "booking": {**BOOKING, **value}, "revision": None})
            self.assertEqual(result.status_code, 422)
            self.assertNotIn("TEST SET", result.text)
        for config in ("invalid", '{"artist-unknown":{}}', '{"artist-byron":{"subject":"x","wikidata":"bad"}}'):
            with patch.dict(os.environ, {"SYNQ_VERIFIED_PARTNERS": config}):
                self.assertEqual(self.a.get(PREFIX + "/directory").status_code, 503)
        self.assertFalse(self.db.parent.exists())

    def test_concurrent_retries_and_per_sender_cap(self):
        rev = self.publish()
        payload = self.message(rev)
        with ThreadPoolExecutor(max_workers=4) as executor:
            replies = list(executor.map(lambda _: self.a.post(PREFIX + "/messages", json=payload), range(6)))
        self.assertTrue(all(r.status_code == 200 and r.json() == replies[0].json() for r in replies))
        self.assertEqual(len(self.inbox(self.artist)[0]["messages"]), 1)
        for _ in range(11):
            self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message(rev)).status_code, 200)
        self.assertEqual(self.a.post(PREFIX + "/messages", json=self.message(rev)).status_code, 429)
