"""Integration tests for the offer router in its own app and lifecycle."""
import hashlib
import os
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from . import offers

BASE = offers.OFFER_PREFIX
DRAFT = {
    "title": "Cros de iarnă", "partnerName": "Apă Mică", "cashAmount": 145.25,
    "activation": "Hidratare la final", "deliverables": "Punct de hidratare şi un cod dedicat",
}


def client():
    app = FastAPI()
    app.include_router(offers.router)

    @app.post("/fixture/{subject}")
    def session(subject: str, request: Request):
        request.session["sub"] = subject
        return {}

    app.add_middleware(SessionMiddleware, secret_key="test-key")
    return TestClient(app)


class OfferTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.db = Path(self.temp.name) / "nested" / "test.sqlite3"
        self.env = patch.dict(os.environ, {"AUTH_DISABLED": "true", "NIBIRU_OFFERS_DB": str(self.db)})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.client = client()

    def create(self, **fields):
        response = self.client.post(BASE, json={**DRAFT, **fields})
        self.assertEqual(response.status_code, 201, response.text)
        self.assertEqual(response.headers["cache-control"], "no-store, private")
        return response.json()

    def test_first_response_roundtrip_and_restart_storage(self):
        created = self.create()
        to = BASE + "/reply/" + created["recipientToken"]
        private = BASE + "/owner/" + created["ownerToken"]

        recipient = client()
        seen = recipient.get(to)
        self.assertEqual(seen.status_code, 200)
        self.assertEqual(seen.headers["referrer-policy"], "no-referrer")
        self.assertEqual(seen.headers["x-robots-tag"], "noindex, nofollow")
        self.assertEqual(seen.json()["offer"], DRAFT)
        self.assertEqual(seen.json()["status"], "pending")
        self.assertNotIn("ownerToken", seen.text)
        self.assertNotIn("owner_scope", seen.text)
        self.assertNotIn("recipientToken", seen.text)
        self.assertEqual(recipient.get(BASE + "/reply/" + created["ownerToken"]).status_code, 404)
        self.assertEqual(recipient.get(BASE + "/owner/" + created["recipientToken"]).status_code, 404)

        reply = {"action": "counter", "counterAmount": 0, "note": "Oferim 250 de sticle."}
        answered = recipient.post(to, json=reply)
        self.assertEqual(answered.status_code, 200, answered.text)
        self.assertEqual(answered.json()["status"], "counter")
        self.assertEqual(answered.json()["response"]["counterAmount"], 0)

        reopened = client().get(private)
        self.assertEqual(reopened.status_code, 200)
        self.assertEqual(reopened.json()["response"], answered.json()["response"])

    def test_booking_keeps_the_organizer_as_payer(self):
        created = self.create(cashPayer="organizer", cashAmount=None)
        to = BASE + "/reply/" + created["recipientToken"]
        private = BASE + "/owner/" + created["ownerToken"]
        self.assertEqual(self.client.get(to).json()["offer"]["cashPayer"], "organizer")
        self.assertIsNone(self.client.get(to).json()["offer"]["cashAmount"])
        response = self.client.post(to, json={"action": "counter", "counterAmount": 800})
        self.assertEqual(response.status_code, 200)
        saved = self.client.get(private).json()
        self.assertEqual(saved["offer"]["cashPayer"], "organizer")
        self.assertEqual(saved["response"]["counterAmount"], 800)

    def test_retry_identical_is_idempotent_but_conflict_is_rejected(self):
        created = self.create(cashAmount=None)
        to = BASE + "/reply/" + created["recipientToken"]
        first = self.client.post(to, json={"action": "interested", "note": "   "})
        retry = client().post(to, json={"action": "interested"})
        conflict = client().post(to, json={"action": "declined"})
        self.assertEqual(first.status_code, 200)
        self.assertEqual(retry.json(), first.json())
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(conflict.headers["cache-control"], "no-store, private")
        self.assertEqual(client().get(to).json()["offer"]["cashAmount"], None)

    def test_concurrent_replies_cannot_both_win(self):
        created = self.create()
        to = BASE + "/reply/" + created["recipientToken"]
        with ThreadPoolExecutor(max_workers=2) as pool:
            result = list(pool.map(lambda value: client().post(to, json={"action": value}).status_code,
                                   ["interested", "declined"]))
        self.assertEqual(sorted(result), [200, 409])

    def test_production_session_subject_owns_offer(self):
        with patch.dict(os.environ, {"AUTH_DISABLED": "false"}):
            self.assertEqual(self.client.post(BASE, json=DRAFT).status_code, 401)
            self.client.post("/fixture/org-a")
            created = self.create()
            private = BASE + "/owner/" + created["ownerToken"]
            public = BASE + "/reply/" + created["recipientToken"]
            self.assertEqual(client().get(private).status_code, 401)
            other = client()
            other.post("/fixture/org-b")
            self.assertEqual(other.get(private).status_code, 404)
            self.assertEqual(other.get(public).status_code, 200)
            self.assertEqual(client().post(public, json={"action": "interested"}).status_code, 200)
            self.assertEqual(self.client.get(private).json()["status"], "interested")
            same = client()
            same.post("/fixture/org-a")
            self.assertEqual(same.get(private).status_code, 200)

    def test_capabilities_random_separate_and_hashed_at_rest(self):
        first, second = self.create(), self.create()
        tokens = [first["ownerToken"], first["recipientToken"], second["ownerToken"], second["recipientToken"]]
        self.assertEqual(len(set(tokens)), 4)
        self.assertTrue(all(offers.TOKEN.fullmatch(token) for token in tokens))
        with sqlite3.connect(self.db) as db:
            rows = db.execute("SELECT recipient_digest, owner_digest FROM partner_offers").fetchall()
        self.assertEqual({value for row in rows for value in row},
                         {hashlib.sha256(token.encode()).hexdigest() for token in tokens})

    def test_expired_reply_link_does_not_prevent_owner_read(self):
        with patch.object(offers.time, "time", return_value=1700000000):
            created = self.create()
        with patch.object(offers.time, "time", return_value=1700000000 + offers.TTL_SECONDS):
            self.assertEqual(self.client.get(BASE + "/reply/" + created["recipientToken"]).status_code, 410)
            self.assertEqual(self.client.post(BASE + "/reply/" + created["recipientToken"],
                                              json={"action": "interested"}).status_code, 410)
            self.assertEqual(self.client.get(BASE + "/owner/" + created["ownerToken"]).json()["status"], "expired")

    def test_invalid_or_private_fields_rejected_without_echo(self):
        for fields in ({"cashAmount": False}, {"cashAmount": "145.25"}, {"cashAmount": -1},
                       {"cashAmount": 2.001}, {"cashAmount": 10**400},
                       {"title": "   "}, {"deliverables": "x"*1001}, {"margin": "PRIVATE_VALUE"}):
            with self.subTest(fields=fields):
                response = self.client.post(BASE, json={**DRAFT, **fields})
                self.assertEqual(response.status_code, 422, response.text)
                self.assertNotIn("PRIVATE_VALUE", response.text)
                self.assertEqual(response.headers["cache-control"], "no-store, private")
        self.assertEqual(self.client.post(BASE, content=b"x"*20_000,
                                          headers={"content-type":"application/json"}).status_code, 413)
        self.assertEqual(self.client.post(BASE, data=DRAFT).status_code, 415)

    def test_write_origin_and_reply_rules(self):
        self.assertEqual(self.client.post(BASE, json=DRAFT, headers={"origin": "https://not-the-app.example"}).status_code, 403)
        self.assertEqual(self.client.post(BASE, json=DRAFT, headers={"origin": "http://testserver"}).status_code, 201)
        created = self.create()
        to = BASE + "/reply/" + created["recipientToken"]
        for reply in ({"action":"counter"}, {"action":"counter","note":"    "},
                      {"action":"interested","counterAmount": 0}, {"action":"declined","note":"x"*601}):
            self.assertEqual(self.client.post(to, json=reply).status_code, 422)
        self.assertEqual(self.client.post(to, json={"action":"counter","note":"Propun altă dată."},
                                          headers={"sec-fetch-site":"cross-site"}).status_code, 403)
        self.assertEqual(self.client.post(to, json={"action":"counter","note":"Propun altă dată."}).status_code, 200)

    def test_auth_exception_narrowly_matches_reply_method_and_path(self):
        token = "A" * 43
        self.assertTrue(offers.can_open_public_reply("GET", BASE + "/reply/" + token))
        self.assertTrue(offers.can_open_public_reply("POST", BASE + "/reply/" + token))
        for method, path in [("DELETE", BASE+"/reply/"+token), ("GET", BASE+"/reply/"+token+"/"),
                             ("POST", BASE), ("GET", BASE + "/owner/" + token), ("GET", BASE+"/reply/nonvalid")]:
            self.assertFalse(offers.can_open_public_reply(method, path))


if __name__ == "__main__":
    unittest.main()
