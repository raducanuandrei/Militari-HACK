"""Read-only authenticated offer inbox, using actual SQLite offer/response routes."""
import os
import sqlite3
import tempfile
import time
import unittest
from datetime import datetime
from pathlib import Path
from unittest.mock import patch

from . import offers
from .test_offers import client

BASE = offers.OFFER_PREFIX
INBOX = BASE + "/inbox"


class InboxTests(unittest.TestCase):
    def setUp(self):
        storage = tempfile.TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.db = Path(storage.name) / "offers" / "production-shaped.sqlite3"
        config = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db)})
        config.start()
        self.addCleanup(config.stop)
        self.a = self.browser("auth0|Alice")
        self.b = self.browser("auth0|alice")
        self.recipient = self.browser()

    def browser(self, subject: str | None = None):
        browser = client()
        self.addCleanup(browser.close)
        if subject is not None:
            self.assertEqual(browser.post("/fixture/" + subject).status_code, 200)
        return browser

    def create(self, browser, title, partner="Echipa exemplu"):
        result = browser.post(BASE, json={
            "title": title, "partnerName": partner, "cashAmount": 579.01, "cashPayer": "organizer",
            "activation": "CONȚINUT_PRIVAT_LOC_ACTIVARE", "deliverables": "CONȚINUT_PRIVAT_LIVRABILE",
        })
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()

    def reply(self, created, action):
        result = self.recipient.post(BASE + "/reply/" + created["recipientToken"], json={
            "action": action, "counterAmount": 321.55 if action == "counter" else None,
            "note": "NOTĂ_PRIVATĂ_A_PARTENERULUI",
        })
        self.assertEqual(result.status_code, 200, result.text)

    def update(self, created, query, value):
        # Private fixture setup only. GET does not change any serialised offer amount.
        with sqlite3.connect(self.db) as db:
            db.execute(query, (value, offers._digest(created["ownerToken"])))

    def test_owner_scope_exact_and_projection_excludes_sensitive_fields(self):
        offer_a = self.create(self.a, "Oferta A", "Brand A")
        offer_b = self.create(self.b, "Oferta B", "Brand B")
        self.reply(offer_a, "counter")
        before = self.db.read_bytes(), self.db.stat().st_mtime_ns
        listed = self.a.get(INBOX, params={"owner": "auth0|alice"})
        self.assertEqual(listed.status_code, 200, listed.text)
        self.assertEqual(listed.headers["cache-control"], "no-store, private")
        self.assertIn("cookie", listed.headers["vary"].lower())
        rows = listed.json()["offers"]
        self.assertEqual(len(rows), 1)
        item = rows[0]
        self.assertEqual(set(item), {"id", "title", "partnerName", "status", "createdAt", "expiresAt", "repliedAt"})
        self.assertEqual((item["title"], item["partnerName"], item["status"]), ("Oferta A", "Brand A", "counter"))
        self.assertEqual(datetime.fromisoformat(item["repliedAt"]).utcoffset().total_seconds(), 0)
        self.assertRegex(item["id"], r"^offer-[a-f0-9]{32}$")
        for private in (
            offer_a["ownerToken"], offer_a["recipientToken"], offer_b["ownerToken"], offer_b["recipientToken"],
            offers._digest(offer_a["ownerToken"]), offers._digest(offer_a["recipientToken"]), "auth0|Alice",
            "Oferta B", "Brand B", "579.01", "321.55", "CONȚINUT_PRIVAT", "NOTĂ_PRIVATĂ",
        ):
            self.assertNotIn(private, listed.text)
        self.assertEqual(self.b.get(INBOX).json()["offers"][0]["title"], "Oferta B")
        self.assertEqual(self.browser("auth0|Alice").get(INBOX).json()["offers"][0]["id"], item["id"])
        # Inspect actual token routes, not only the different identifier regex.
        self.assertEqual(self.a.get(BASE + "/owner/" + item["id"]).status_code, 404)
        self.assertEqual(self.recipient.get(BASE + "/reply/" + item["id"]).status_code, 404)
        self.assertEqual((self.db.read_bytes(), self.db.stat().st_mtime_ns), before)

    def test_every_status_and_responded_offers_remain_responded_after_expiry(self):
        changed = {}
        for label in ("pending", "expired", "interested", "declined", "counter"):
            created = self.create(self.a, label)
            if label in ("interested", "declined", "counter"):
                self.reply(created, label)
            if label in ("expired", "declined"):
                self.update(created, "UPDATE partner_offers SET expires_at = ? WHERE owner_digest = ?", int(time.time()) - 1)
            changed[label] = created
        rows = self.a.get(INBOX).json()["offers"]
        self.assertEqual({row["title"]: row["status"] for row in rows}, {key: key for key in changed})
        self.assertEqual({row["title"] for row in rows if row["repliedAt"] is None}, {"pending", "expired"})

    def test_sorted_and_capped_default_and_explicit_limit(self):
        now = int(time.time())
        for ix in range(53):
            created = self.create(self.a, f"#{ix}")
            self.update(created, "UPDATE partner_offers SET created_at = ? WHERE owner_digest = ?", now - 60 + ix)
        self.create(self.b, "not part of quota")
        default = self.a.get(INBOX).json()["offers"]
        self.assertEqual([row["title"] for row in default], [f"#{ix}" for ix in range(52, 32, -1)])
        self.assertEqual(len(self.a.get(INBOX, params={"limit": 50}).json()["offers"]), 50)
        self.assertEqual(self.a.get(INBOX, params={"limit": 1}).json()["offers"], default[:1])
        for bad in ("0", "51", "-1", "nan", "hello"):
            self.assertEqual(self.a.get(INBOX, params={"limit": bad}).status_code, 422)

    def test_demo_and_unauthenticated_denied_without_db_evaluation(self):
        anonymous = self.browser()
        self.assertFalse(offers.can_open_public_reply("GET", INBOX))
        self.assertEqual(anonymous.get(INBOX, headers={"x-test": "auth0|Alice", "x-vercel-user-id": "auth0|Alice"}).status_code, 401)
        self.assertFalse(self.db.parent.exists())
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.create(anonymous, "Oferta demonstrativă comună")
            self.assertEqual(anonymous.get(INBOX).status_code, 403)
            self.assertEqual(self.a.get(INBOX).status_code, 403)

    def test_no_database_is_empty_and_never_initialized_by_get(self):
        self.assertEqual(self.a.get(INBOX).json(), {"offers": []})
        self.assertFalse(self.db.parent.exists())
        self.db.parent.mkdir()
        sqlite3.connect(self.db).close()
        self.assertEqual(self.a.get(INBOX).json(), {"offers": []})
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM sqlite_master").fetchone()[0], 0)

    def test_cross_site_and_corrupt_rows_are_not_leaked(self):
        self.assertEqual(self.a.get(INBOX, headers={"sec-fetch-site": "cross-site"}).status_code, 403)
        self.assertEqual(self.a.get(INBOX, headers={"origin": "https://foreign.example"}).status_code, 403)
        bad = self.create(self.a, "Coruptă")
        self.update(bad, "UPDATE partner_offers SET reply = ? WHERE owner_digest = ?", "{")
        self.create(self.a, "Validă")
        self.assertEqual([item["title"] for item in self.a.get(INBOX).json()["offers"]], ["Validă"])
