"""Private proposal API tested with isolated sessions and disposable storage."""
import os
import secrets
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from . import member_directory
from .member_connect import PREFIX, router

BASE = "https://synq.test"
TERMS = {
    "feeCents": 125000,
    "service": "Producție video",
    "deliverables": "Două materiale verticale",
    "deadline": "2028-07-12",
    "rights": "Organic, 30 de zile",
    "exclusivity": "",
}


class MemberDealTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "offers.sqlite3"
        config = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db),
                                        "SYNQ_VERIFIED_PARTNERS": "{}", "NIBIRU_CONTRACT_ORGANIZATIONS": "{}"})
        config.start()
        self.addCleanup(config.stop)
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.add_middleware(SessionMiddleware, secret_key="member-deals-test-only", https_only=True)

        @self.app.post("/fixture/{subject}")
        def fixture(subject: str, request: Request):
            request.session["sub"] = subject
            return {}
        self.brand, self.artist, self.other = (self.login(role) for role in ["brand", "artist", "other"])
        self.viewers = {c: self.directory(c)["viewer"] for c in (self.brand, self.artist, self.other)}

    def route(self, path):
        return PREFIX + path

    def login(self, subject=None):
        client = TestClient(self.app, base_url=BASE, headers={"Origin": BASE})
        self.addCleanup(client.close)
        if subject:
            self.assertEqual(client.post("/fixture/" + subject).status_code, 200)
        return client

    def directory(self, client):
        r = client.get(self.route("/directory"))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def listing(self, client=None, *, revision=None, member=None):
        client = client or self.artist
        payload = {"viewer": self.viewers[client], "revision": revision, "member": member}
        response = client.post(self.route("/members"), json=payload)
        self.assertEqual(response.status_code, 200, response.text)
        return response.json()["member"]

    def thread(self, member=None):
        self.published = self.listing(member=member or {
            "name": "Ansamblu Mărțișor", "role": "artist", "service": "Sesiune acustică", "feeCents": 125000,
        })
        result = self.brand.post(self.route("/members/search"), json={
            "viewer": self.viewers[self.brand], "role": "artist", "query": "martisor",
        })
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.json()["members"], [self.published])
        r = self.brand.post(self.route("/messages"), json={
            "viewer": self.viewers[self.brand], "partnerId": self.published["partnerId"],
            "revision": self.published["revision"], "requestId": secrets.token_urlsafe(24), "message": "Bună ziua!",
        })
        self.assertEqual(r.status_code, 200, r.text)
        self.thread_id = r.json()["threadId"]
        self.deal = self.route("/deals/") + self.thread_id
        return r.json()

    def action(self, client, action="propose", version=0, terms=TERMS, **changes):
        return client.post(self.deal, json={
            "viewer": self.viewers[client], "revision": self.published["revision"],
            "requestId": secrets.token_urlsafe(24), "expectedVersion": version,
            "action": action, **({"terms": terms} if action == "propose" else {}), **changes,
        })

    def test_listing_and_message_to_counteroffer_and_dossier_after_new_session(self):
        self.listing(self.brand, member={"name": "Atelier de brand", "role": "brand"})
        self.thread()
        self.assertEqual(self.published["service"], "Sesiune acustică")
        self.assertEqual(self.published["feeCents"], 125000)
        inbox = self.artist.get(self.route("/inbox")).json()["threads"]
        self.assertEqual(inbox[0]["counterpartName"], "Atelier de brand")
        self.assertEqual(inbox[0]["revision"], self.published["revision"])
        empty = self.brand.get(self.deal)
        self.assertEqual(empty.status_code, 200, empty.text)
        self.assertEqual(empty.json(), {"viewer": self.viewers[self.brand], "threadId": self.thread_id,
                                       "versions": [], "acceptedVersion": None, "dossierId": None})
        self.assertIn("no-store", empty.headers["Cache-Control"])

        first = self.action(self.brand)
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(first.json()["versions"][0]["terms"], TERMS)
        self.assertEqual(self.action(self.brand, "accept", 1).status_code, 403)

        counter_terms = {**TERMS, "feeCents": 141500, "exclusivity": "Fără exclusivitate"}
        nonce = secrets.token_urlsafe(24)
        counter = self.action(self.artist, version=1, terms=counter_terms, requestId=nonce)
        self.assertEqual(counter.status_code, 200, counter.text)
        self.assertEqual([x["mine"] for x in counter.json()["versions"]], [False, True])
        self.assertEqual(self.action(self.artist, version=1, terms=counter_terms, requestId=nonce).json(), counter.json())
        self.assertEqual(self.action(self.brand, "accept", 1).status_code, 409)
        self.assertEqual(self.action(self.artist, "accept", 2).status_code, 403)

        nonce = secrets.token_urlsafe(24)
        agreed = self.action(self.brand, "accept", 2, requestId=nonce)
        self.assertEqual(agreed.status_code, 200, agreed.text)
        self.assertEqual(agreed.json()["acceptedVersion"], 2)
        self.assertEqual(self.action(self.brand, "accept", 2, requestId=nonce).json(), agreed.json())
        self.assertEqual(self.action(self.artist, version=2).status_code, 409)
        reopened = self.login("artist")
        snapshot = reopened.get(self.deal + "/dossier")
        self.assertEqual(snapshot.status_code, 200, snapshot.text)
        self.assertEqual(snapshot.json()["terms"], counter_terms)
        self.assertEqual(snapshot.json()["status"], "agreed")
        self.assertEqual(snapshot.json()["id"], agreed.json()["dossierId"])
        self.assertEqual(reopened.get(self.route("/dossiers")).json()["dossiers"], [snapshot.json()])
        self.assertEqual(self.other.get(self.route("/dossiers")).json()["dossiers"], [])
        self.assertEqual(self.other.get(self.deal).status_code, 404)
        self.assertEqual(self.other.get(self.deal + "/dossier").status_code, 404)
        self.assertNotIn(self.viewers[self.artist], agreed.text)
        self.assertNotIn(self.viewers[self.brand], snapshot.text)

    def test_private_values_invalid_input_and_withdrawal(self):
        self.thread()
        invalid_terms = [
            {**TERMS, "feeCents": True}, {**TERMS, "feeCents": 12.22},
            {**TERMS, "deadline": "2028-02-31"}, {**TERMS, "service": " "},
            {**TERMS, "budgetEur": 99_999_999}, {**TERMS, "feeCents": -10},
        ]
        for terms in invalid_terms:
            r = self.action(self.brand, terms=terms)
            self.assertEqual(r.status_code, 422, r.text)
            self.assertNotIn("99999999", r.text)
            self.assertNotIn("Două materiale", r.text)
        self.assertEqual(self.login().get(self.deal).status_code, 401)
        self.assertEqual(self.action(self.other).status_code, 404)
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.assertEqual(self.brand.get(self.deal).status_code, 403)
        scoped = {"NIBIRU_CONTRACT_ORGANIZATIONS": '{"brand":"another-company"}'}
        with patch.dict(os.environ, scoped):
            self.assertEqual(self.brand.get(self.deal).status_code, 404)
        self.assertEqual(self.action(self.brand).status_code, 200)
        self.listing(revision=self.published["revision"], member=None)
        self.assertEqual(self.action(self.artist, "accept", 1).status_code, 409)
        self.assertEqual(len(self.artist.get(self.deal).json()["versions"]), 1)

    def test_competing_edits_never_overwrite_an_existing_version(self):
        self.thread()
        with ThreadPoolExecutor(max_workers=2) as pool:
            result = list(pool.map(lambda value: self.action(self.brand, terms={**TERMS, "feeCents": value}), [2000, 3000]))
        self.assertCountEqual([r.status_code for r in result], [200, 409])
        self.assertEqual(len(self.brand.get(self.deal).json()["versions"]), 1)

    def test_old_members_schema_preserves_records_and_optional_fields(self):
        with sqlite3.connect(self.db) as db:
            db.row_factory = sqlite3.Row
            db.execute("""CREATE TABLE synq_members (
                partner TEXT PRIMARY KEY, holder TEXT NOT NULL UNIQUE, principal TEXT NOT NULL UNIQUE,
                revision TEXT NOT NULL, name TEXT NOT NULL, normalized TEXT NOT NULL, role TEXT NOT NULL)""")
            db.execute("INSERT INTO synq_members VALUES('member-old', ?, ?, ?, 'Known Artist', 'knownartist', 'artist')",
                       (self.viewers[self.artist], self.viewers[self.artist], "z" * 24))
            old = member_directory.own(db, self.viewers[self.artist])
            self.assertNotIn("feeCents", old)
            member_directory.prepare(db)
            self.assertEqual(old, member_directory.own(db, self.viewers[self.artist]))
        self.assertEqual(self.listing(revision=old["revision"], member={
            "name": "Known Artist", "role": "artist", "feeCents": 0, "service": " "})["feeCents"], 0)
