"""Authenticated, immutable negotiations over real SQLite and FastAPI."""
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from . import offers
from .test_offers import client, DRAFT, BASE


class RevisionTests(unittest.TestCase):
    def setUp(self):
        storage = tempfile.TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.db = Path(storage.name) / "offers.sqlite3"
        config = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db)})
        config.start()
        self.addCleanup(config.stop)
        self.owner = self.session("Alice")
        self.other = self.session("alice")
        self.anonymous = self.session()
        self.original = self.owner.post(BASE, json={**DRAFT, "cashPayer": "organizer"}).json()

    def session(self, subject=None):
        visitor = client()
        self.addCleanup(visitor.close)
        if subject:
            self.assertEqual(visitor.post("/fixture/" + subject).status_code, 200)
        return visitor

    def reply(self, tokens, action="counter"):
        answer = self.anonymous.post(BASE + "/reply/" + tokens["recipientToken"],
                                     json={"action": action, "note": "Private conditions."})
        self.assertEqual(answer.status_code, 200)
        self.assertNotIn("negotiation", answer.json())

    def status(self, tokens):
        return self.owner.get(BASE + "/owner/" + tokens["ownerToken"]).json()

    def update(self, tokens, visitor=None, **changes):
        return (visitor or self.owner).post(BASE + "/revisions", json={
            "ownerToken": tokens["ownerToken"], "cashAmount": 300, "activation": DRAFT["activation"],
            "deliverables": DRAFT["deliverables"], **changes,
        })

    def test_only_the_owner_can_revise_with_private_token_after_counter(self):
        self.assertEqual(self.update(self.original).status_code, 409)
        self.reply(self.original)
        self.assertEqual(self.update(self.original, self.other).status_code, 404)
        self.assertEqual(self.update(self.original, self.anonymous).status_code, 401)
        self.assertEqual(self.update(self.original, ownerToken=self.original["recipientToken"]).status_code, 404)
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.assertEqual(self.update(self.original).status_code, 403)
        self.assertEqual(self.owner.post(BASE + "/revisions", headers={"origin": "https://other.invalid"}, json={}).status_code, 403)
        self.assertFalse(offers.can_open_public_reply("POST", BASE + "/revisions"))
        for changes in ({"cashAmount": DRAFT["cashAmount"]}, {"cashAmount": -1}, {"cashAmount": True},
                        {"cashPayer": "partner"}, {"partnerName": "Another"}, {"title": "Changed"},
                        {"activation": " "}, {"privateNote": "Private"}, {"deliverables": "X" * 1001}):
            with self.subTest(changes=changes):
                error = self.update(self.original, **changes)
                self.assertEqual(error.status_code, 422)
                self.assertNotIn(self.original["ownerToken"], error.text)
        self.assertTrue(self.status(self.original)["negotiation"]["canRevise"])

    def test_latest_only_in_inbox_stable_id_and_private_timeline(self):
        tokens = self.original
        for version in range(1, 4):
            listing = self.owner.get(BASE + "/inbox").json()["offers"]
            self.assertEqual(len(listing), 1)
            if version == 1:
                key = listing[0]["id"]
            self.assertEqual(listing[0]["id"], key)
            self.assertEqual(listing[0]["status"], "pending")
            self.assertEqual(self.other.get(BASE + "/inbox").json(), {"offers": []})
            snapshot = self.status(tokens)
            self.assertEqual(snapshot["negotiation"]["id"], key)
            self.assertEqual(len(snapshot["negotiation"]["priorVersions"]), version - 1)
            self.assertEqual(snapshot["offer"]["cashPayer"], "organizer")
            self.assertNotIn("Private conditions.", str(snapshot))
            self.reply(tokens)
            self.assertTrue(self.status(tokens)["negotiation"]["canRevise"])
            result = self.update(tokens, cashAmount=300 + version)
            self.assertEqual(result.status_code, 201)
            self.assertEqual(result.headers["cache-control"], "no-store, private")
            self.assertEqual(set(result.json()), {"ownerToken", "recipientToken", "expiresAt"})
            previous = self.status(tokens)
            self.assertTrue(previous["negotiation"]["revised"])
            self.assertFalse(previous["negotiation"]["canRevise"])
            self.assertEqual(self.update(tokens).status_code, 409)
            self.assertEqual(previous["offer"], snapshot["offer"])
            self.assertEqual(previous["status"], "counter")
            tokens = result.json()
            public = self.anonymous.get(BASE + "/reply/" + tokens["recipientToken"])
            self.assertEqual(public.json()["offer"]["cashAmount"], 300 + version)
            for hidden in ["Private conditions.", "ownerToken", "negotiation", key]:
                self.assertNotIn(hidden, public.text)
            for token in [tokens["ownerToken"], tokens["recipientToken"]]:
                self.assertNotIn(token.encode(), self.db.read_bytes())
        self.reply(tokens, "interested")
        self.assertEqual(self.update(tokens).status_code, 409)

    def test_racing_tabs_only_one_child(self):
        self.reply(self.original)
        owners = [self.owner, self.session("Alice")]
        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda actor: self.update(self.original, actor).status_code, owners))
        self.assertEqual(sorted(outcomes), [201, 409])

    def test_declined_and_version_limit_fail_closed(self):
        self.reply(self.original, "declined")
        self.assertEqual(self.update(self.original).status_code, 409)
        with patch.object(offers, "MAX_VERSIONS", 2):
            first = self.owner.post(BASE, json=DRAFT).json()
            self.reply(first)
            second = self.update(first).json()
            self.reply(second)
            self.assertFalse(self.status(second)["negotiation"]["canRevise"])
            self.assertEqual(self.update(second, cashAmount=700).status_code, 409)
