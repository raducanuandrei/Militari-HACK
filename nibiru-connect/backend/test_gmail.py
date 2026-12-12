"""Google calls are mocked at the transport; no real authentication or mail."""
from __future__ import annotations

import base64
import hashlib
import json
import os
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from email import policy
from email.parser import BytesParser
from pathlib import Path
from threading import Event
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

import httpx
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from . import gmail

BASE = gmail.PREFIX
ORIGIN = "https://nibiru.example"
OUTBOUND = {"recipient": "contact@example.com", "subject": "Propunere · București",
            "body": "Bună!\n\nInvitația de test:\nhttps://nibiru.example/#offer=synthetic"}
VERIFY_TOKEN = "private-short-lived-google-token"


def browser(owner: str | None = "auth0|organizer") -> TestClient:
    app = FastAPI()
    app.include_router(gmail.router)

    @app.post("/fixture/{owner}")
    def session(owner: str, request: Request):
        request.session["sub"] = owner
        return {}

    @app.get("/leave-fixture")
    def logout(request: Request):
        gmail.forget_session(request)
        request.session.clear()
        return {}

    app.add_middleware(SessionMiddleware, secret_key="test-key", https_only=True)
    instance = TestClient(app, base_url=ORIGIN)
    if owner:
        instance.post("/fixture/" + owner)
    return instance


class GmailTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db = Path(self.temp.name) / "send.sqlite3"
        self.env = patch.dict(os.environ, {
            "AUTH_DISABLED": "false", "NIBIRU_ENABLE_GMAIL": "1", "NIBIRU_GMAIL_ORIGIN": ORIGIN,
            "NIBIRU_GMAIL_CLIENT_ID": "fake-oauth-client", "NIBIRU_GMAIL_CLIENT_SECRET": "not-a-real-secret",
            "NIBIRU_GMAIL_DB": str(self.db), "NIBIRU_GMAIL_LEDGER_KEY": "opaque-test-key-at-least-32-characters",
        })
        self.env.start()
        self.addCleanup(self.env.stop)
        self.scope = f"openid email {gmail.SEND_SCOPE}"
        self.verified = True
        self.send_code = 200
        self.provider_requests = []
        self.before_provider_send = None
        self.connection = browser()
        self.addCleanup(self.connection.close)
        self.mock = patch.object(gmail, "client", lambda: httpx.AsyncClient(transport=httpx.MockTransport(self.google)))
        self.mock.start()
        self.addCleanup(self.mock.stop)
        self.addCleanup(self.clear_memory)

    def clear_memory(self):
        with gmail.state_lock:
            for table in (gmail.pending, gmail.exchanges, gmail.accounts, gmail.previews):
                table.clear()

    def google(self, request: httpx.Request) -> httpx.Response:
        self.provider_requests.append(request)
        url = str(request.url)
        if url == gmail.TOKEN_URL:
            return httpx.Response(200, json={"scope": self.scope, "access_token": VERIFY_TOKEN,
                                             "expires_in": 3600, "refresh_token": "must-not-be-retained"})
        if url == gmail.IDENTITY_URL:
            return httpx.Response(200, json={"sub": "google-user-id", "email": "sender@example.com",
                                             "email_verified": self.verified})
        if url == gmail.SEND_URL:
            if self.before_provider_send:
                self.before_provider_send()
            return httpx.Response(self.send_code, json={"id": "test_gmail_message_1"} if self.send_code == 200 else {})
        raise AssertionError(f"Unexpected provider API: {request.method} {url}")

    def requests_to(self, url: str) -> list[httpx.Request]:
        return [r for r in self.provider_requests if str(r.url) == url]

    def post(self, url, payload=None, connection=None):
        instance = self.connection if connection is None else connection
        return instance.post(BASE + url, json=payload, headers={"Origin": ORIGIN})

    def start_oauth(self, connection=None):
        response = self.post("/connect", connection=connection)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.headers["cache-control"], "no-store")
        url = urlsplit(response.json()["url"])
        self.assertEqual(url.hostname, "accounts.google.com")
        query = parse_qs(url.query)
        self.assertEqual(query["scope"], [f"openid email {gmail.SEND_SCOPE}"])
        self.assertEqual(query["access_type"], ["online"])
        self.assertEqual(query["code_challenge_method"], ["S256"])
        self.assertEqual(query["redirect_uri"], [ORIGIN + BASE + "/callback"])
        return query

    def authenticate(self, connection=None):
        instance = self.connection if connection is None else connection
        query = self.start_oauth(instance)
        reply = instance.get(BASE + "/callback", params={"state": query["state"][0], "code": "test-code"})
        self.assertEqual(reply.status_code, 200, reply.text)
        token_body = parse_qs(self.requests_to(gmail.TOKEN_URL)[-1].content.decode())
        expected = base64.urlsafe_b64encode(hashlib.sha256(token_body["code_verifier"][0].encode()).digest()).rstrip(b"=").decode()
        self.assertEqual(query["code_challenge"], [expected])
        self.assertNotIn(VERIFY_TOKEN, reply.text)
        self.assertNotIn(VERIFY_TOKEN, str(instance.cookies))
        self.assertNotIn("must-not-be-retained", str(gmail.accounts))
        return query

    def prepare(self, payload=OUTBOUND, connection=None):
        reply = self.post("/draft", payload, connection)
        self.assertEqual(reply.status_code, 200, reply.text)
        self.assertEqual(reply.json()["from"], "sender@example.com")
        return reply.json()["confirmationId"]

    def send(self, confirmation, connection=None):
        return self.post("/send", {"confirmed": True, "confirmationId": confirmation}, connection)

    def test_feature_disabled_and_demo_always_disabled(self):
        for config in ({"NIBIRU_ENABLE_GMAIL": "0"}, {"AUTH_DISABLED": "true"}, {"NIBIRU_GMAIL_DB": "relative.db"}, {"NIBIRU_GMAIL_ORIGIN": "http://example.com"}):
            with patch.dict(os.environ, config):
                self.assertFalse(self.connection.get(BASE + "/status").json()["available"])
                self.assertEqual(self.post("/connect").status_code, 503)
        self.assertEqual(self.provider_requests, [])

    def test_auth_and_origin_required_for_every_mutation(self):
        guest = browser(None)
        self.addCleanup(guest.close)
        self.assertEqual(guest.get(BASE + "/status").status_code, 401)
        self.assertEqual(self.post("/connect", connection=guest).status_code, 401)
        for endpoint in ("/connect", "/disconnect", "/draft", "/send"):
            self.assertEqual(self.connection.post(BASE + endpoint).status_code, 403)
            self.assertEqual(self.connection.post(BASE + endpoint, headers={"Origin": "https://wrong.example"}).status_code, 403)
        self.assertEqual(self.provider_requests, [])

    def test_state_is_one_use_and_exact_browser_session(self):
        other = browser()
        self.addCleanup(other.close)
        pending = self.start_oauth()
        parameters = {"state": pending["state"][0], "code": "test-code"}
        self.assertEqual(other.get(BASE + "/callback", params=parameters).status_code, 400)
        self.assertEqual(self.connection.get(BASE + "/callback", params={**parameters, "state": "a" * 43}).status_code, 400)
        self.assertEqual(self.provider_requests, [])
        self.assertEqual(self.connection.get(BASE + "/callback", params=parameters).status_code, 200)
        self.assertEqual(self.connection.get(BASE + "/callback", params=parameters).status_code, 400)
        self.assertEqual(len(self.requests_to(gmail.TOKEN_URL)), 1)
        self.assertFalse(other.get(BASE + "/status").json()["connected"])

    def test_unverified_email_or_declined_scope_cannot_connect(self):
        for bad_scope in (True, False):
            query = self.start_oauth()
            if bad_scope:
                self.scope = "openid email"
            else:
                self.scope = f"openid email {gmail.SEND_SCOPE}"
                self.verified = False
            fail = self.connection.get(BASE + "/callback", params={"state": query["state"][0], "code": "test-code"})
            self.assertEqual(fail.status_code, 400)
            self.assertFalse(self.connection.get(BASE + "/status").json()["connected"])
        self.assertEqual(len(self.requests_to(gmail.IDENTITY_URL)), 1)

    def test_preview_requires_separate_confirmed_action_exact_payload(self):
        self.authenticate()
        connection = self.connection.get(BASE + "/status")
        self.assertEqual(connection.json(), {"available": True, "connected": True, "email": "sender@example.com"})
        self.assertEqual(connection.headers["cache-control"], "no-store")
        confirmation = self.prepare()
        self.assertEqual(self.requests_to(gmail.SEND_URL), [])
        self.assertEqual(self.post("/send", {"confirmed": False, "confirmationId": confirmation}).status_code, 422)
        self.assertEqual(self.post("/send", {"confirmed": "true", "confirmationId": confirmation}).status_code, 422)
        self.assertEqual(self.post("/send", {"confirmed": True, "confirmationId": confirmation, "recipient": "someone@example.com"}).status_code, 422)
        self.assertEqual(self.requests_to(gmail.SEND_URL), [])
        self.assertEqual(self.send(confirmation).json()["status"], "sent")
        request = self.requests_to(gmail.SEND_URL)[0]
        self.assertEqual(request.headers["Authorization"], f"Bearer {VERIFY_TOKEN}")
        sent = BytesParser(policy=policy.default).parsebytes(base64.urlsafe_b64decode(json.loads(request.content)["raw"]))
        self.assertEqual(sent["From"], "sender@example.com")
        self.assertEqual(sent["To"], OUTBOUND["recipient"])
        self.assertEqual(sent["Subject"], OUTBOUND["subject"])
        self.assertEqual(sent.get_content().replace("\r\n", "\n").strip(), OUTBOUND["body"])
        self.assertIsNone(sent["Bcc"])
        self.assertNotIn(OUTBOUND["recipient"].encode(), self.db.read_bytes())
        self.assertNotIn(OUTBOUND["body"].encode(), self.db.read_bytes())

    def test_recipients_are_single_and_no_header_controls(self):
        self.authenticate()
        for bad in ({"recipient": "one@example.com,two@example.com"}, {"recipient": "some@example.com\r\nBcc: extra@example.com"},
                    {"subject": "hi\r\nBcc: extra@example.com"}, {"recipient": "some..example@example.com"},
                    {"body": "hello\x00there"}):
            response = self.post("/draft", {**OUTBOUND, **bad})
            self.assertEqual(response.status_code, 422)
        self.assertEqual(self.requests_to(gmail.SEND_URL), [])

    def test_latest_preview_replaces_old_and_cannot_be_used_cross_user(self):
        self.authenticate()
        stale = self.prepare()
        new = self.prepare({"recipient": "alternate@example.com", "subject": "Updated", "body": "Updated"})
        other = browser("auth0|other")
        self.addCleanup(other.close)
        self.authenticate(other)
        self.prepare(connection=other)
        self.assertEqual(self.send(stale).status_code, 409)
        self.assertEqual(self.send(new, connection=other).status_code, 409)
        self.assertEqual(self.requests_to(gmail.SEND_URL), [])

    def test_exact_content_not_sent_twice_even_after_reconnect(self):
        self.authenticate()
        confirmation = self.prepare()
        self.assertFalse(self.send(confirmation).json()["alreadySent"])
        self.assertTrue(self.send(confirmation).json()["alreadySent"])
        self.clear_memory()
        self.authenticate()
        self.assertTrue(self.send(self.prepare()).json()["alreadySent"])
        self.assertEqual(len(self.requests_to(gmail.SEND_URL)), 1)

    def test_concurrent_confirmation_claims_dispatch_only_once(self):
        self.authenticate()
        confirmation = self.prepare()
        entered, unblock = Event(), Event()

        def hook():
            entered.set()
            if not unblock.wait(3):
                raise AssertionError("Provider test barrier expired")

        self.before_provider_send = hook
        with ThreadPoolExecutor(max_workers=2) as threads:
            first = threads.submit(self.send, confirmation)
            try:
                self.assertTrue(entered.wait(2))
                self.assertEqual(self.send(confirmation).json()["status"], "unknown")
            finally:
                unblock.set()
            self.assertEqual(first.result(3).json()["status"], "sent")
        self.assertEqual(len(self.requests_to(gmail.SEND_URL)), 1)

    def test_unknown_google_response_is_not_resent_even_after_new_preview(self):
        self.authenticate()
        self.send_code = 504
        self.assertEqual(self.send(self.prepare()).json()["status"], "unknown")
        self.clear_memory()
        self.authenticate()
        self.assertEqual(self.send(self.prepare()).json()["status"], "unknown")
        self.assertEqual(len(self.requests_to(gmail.SEND_URL)), 1)

    def test_definite_rejection_requires_new_preview(self):
        self.authenticate()
        self.send_code = 403
        confirmation = self.prepare()
        self.assertEqual(self.send(confirmation).json()["status"], "rejected")
        self.assertEqual(self.send(confirmation).status_code, 409)
        self.send_code = 200
        self.assertEqual(self.send(self.prepare()).json()["status"], "sent")
        self.assertEqual(len(self.requests_to(gmail.SEND_URL)), 2)

    def test_no_send_without_available_persistent_ledger(self):
        self.authenticate()
        with patch.dict(os.environ, {"NIBIRU_GMAIL_DB": str(Path(self.temp.name) / "missing" / "send.sqlite3")}):
            self.assertEqual(self.send(self.prepare()).status_code, 503)
        self.assertEqual(self.requests_to(gmail.SEND_URL), [])

    def test_logout_forgets_connection_and_prepared_message(self):
        self.authenticate()
        review = self.prepare()
        self.connection.get("/leave-fixture")
        self.assertEqual(gmail.accounts, {})
        self.assertEqual(gmail.previews, {})
        self.assertEqual(self.send(review).status_code, 401)

    def test_account_hourly_readiness_and_per_day_limit(self):
        self.authenticate()
        first = self.prepare()
        with patch.object(gmail, "LEDGER_LIMIT", 1):
            self.assertEqual(self.send(first).json()["status"], "sent")
            second = self.prepare({**OUTBOUND, "subject": "A doua invitație"})
            self.assertEqual(self.send(second).json()["status"], "limited")
        self.assertEqual(len(self.requests_to(gmail.SEND_URL)), 1)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM gmail_send").fetchone()[0], 1)
        with patch.object(gmail.time, "time", return_value=gmail.time.time() + 3700):
            self.assertFalse(self.connection.get(BASE + "/status").json()["connected"])
