"""Connect + Finance over HTTP and a temporary SQLite database, without an IdP."""
import os
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

from fastapi.testclient import TestClient

from . import finance, offers
from .test_offers import BASE, DRAFT, client


FINANCE = "/api/v1/partners/finance/"
BREAKDOWN = dict(baseCents=300_000, rightsCents=105_000, exclusivityCents=45_000, otherCents=0)
AGREEMENT = dict(reference="PRIVATE-AGREEMENT", amountCents=450_000, currency="EUR",
                 confirmedOn="2026-01-02", confirmedExternally=True)
PAYMENT = dict(reference="PRIVATE-PAYMENT", amountCents=120_025, currency="EUR", paidOn="2026-01-03")
OPERATIONS = {"summary": {}, "breakdown": BREAKDOWN, "agreements": AGREEMENT, "payments": PAYMENT}


class FinanceBoundaryTests(unittest.TestCase):
    def setUp(self):
        storage = self.enterContext(tempfile.TemporaryDirectory())
        self.db = Path(storage) / "offers.sqlite3"
        self.enterContext(patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db)}))
        self.owner = self.session("org-A")
        self.recipient = self.session()

    def session(self, subject=None):
        visitor = client()
        visitor.app.include_router(finance.router)
        self.addCleanup(visitor.close)
        if subject:
            self.assertEqual(visitor.post("/fixture/" + subject).status_code, 200)
        return visitor

    def create(self, **changes):
        result = self.owner.post(BASE, json={**DRAFT, **changes})
        self.assertEqual(result.status_code, 201, result.text)
        return result.json()

    def read_or_record(self, tokens, operation="summary"):
        result = self.owner.post(FINANCE + operation, json={
            "ownerToken": tokens["ownerToken"], **OPERATIONS[operation],
        })
        self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(result.headers["cache-control"], "no-store, private")
        self.assertNotIn(tokens["ownerToken"], result.text)
        return result.json()

    def revise(self, tokens, amount):
        revised = self.owner.post(BASE + "/revisions", json={
            "ownerToken": tokens["ownerToken"], "cashAmount": amount,
            "activation": DRAFT["activation"], "deliverables": DRAFT["deliverables"],
        })
        self.assertEqual(revised.status_code, 201)
        return revised.json()

    def test_booking_counter_revision_interest_and_private_records(self):
        original = self.create(cashPayer="organizer", cashAmount=4600)
        first = self.read_or_record(original)
        self.assertEqual(first["proposedCents"], 460_000)
        self.assertEqual((first["payer"], first["payee"]), ("organizer", "partner"))
        self.assertIsNone(first["committedCents"])
        reply = BASE + "/reply/" + original["recipientToken"]
        counter = self.recipient.post(reply, json={"action": "counter", "counterAmount": 4500})
        self.assertEqual(counter.status_code, 200)
        self.assertIsNone(self.read_or_record(original)["committedCents"])
        tokens = self.revise(original, 4500)
        current = self.read_or_record(tokens, "breakdown")
        self.assertEqual(current["opportunityId"], first["opportunityId"])
        self.assertEqual(current["revision"], 2)
        self.assertEqual(current["breakdown"], BREAKDOWN)
        self.assertEqual(current["proposedCents"], 450_000)
        self.assertIsNone(current["committedCents"])
        public = BASE + "/reply/" + tokens["recipientToken"]
        response = self.recipient.post(public, json={"action": "interested"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.json()), {"offer", "createdAt", "expiresAt", "status", "response"})
        self.assertEqual(response.json()["offer"], {**DRAFT, "cashAmount": 4500, "cashPayer": "organizer"})
        self.assertEqual(response.json()["status"], "interested")
        self.assertIsNone(self.read_or_record(tokens)["committedCents"])

        committed = self.read_or_record(tokens, "agreements")
        self.assertEqual(committed["committedCents"], 450_000)
        self.assertEqual(committed["committedRevision"], 2)
        self.assertIsNone(committed["recordedCents"])
        self.assertIsNone(committed["outstandingCents"])
        recorded = self.read_or_record(tokens, "payments")
        self.assertEqual(recorded["committedCents"], 450_000)
        self.assertEqual(recorded["recordedCents"], 120_025)
        self.assertEqual(recorded["outstandingCents"], 329_975)
        self.assertEqual(recorded["payments"][0]["source"], "manual")
        self.assertEqual(recorded["payments"][0]["revision"], 2)
        self.assertEqual(self.read_or_record(tokens), recorded)

        # Neither the previous nor the latest recipient view changes after private writes.
        self.assertEqual(self.recipient.get(reply).json(), counter.json())
        self.assertEqual(self.recipient.get(public).json(), response.json())
        [item] = self.owner.get(BASE + "/inbox").json()["offers"]
        self.assertEqual(item["id"], first["opportunityId"])
        self.assertEqual(set(item), {"id", "title", "partnerName", "status", "createdAt", "expiresAt", "repliedAt"})
        for operation, fields in OPERATIONS.items():
            with self.subTest(stale=operation):
                result = self.owner.post(FINANCE + operation, json={"ownerToken": original["ownerToken"], **fields})
                self.assertEqual(result.status_code, 409)
        self.assertEqual(self.read_or_record(tokens), recorded)

    def test_external_commitment_is_not_repriced_or_recounted_by_a_counteroffer(self):
        original = self.create(cashAmount=4500)
        self.read_or_record(original, "breakdown")
        self.read_or_record(original, "agreements")
        first = self.read_or_record(original, "payments")
        reply = BASE + "/reply/" + original["recipientToken"]
        response = self.recipient.post(reply, json={"action": "counter", "counterAmount": 4000})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn("PRIVATE-", response.text)
        latest = self.read_or_record(self.revise(original, 4100))
        self.assertEqual(latest["proposedCents"], 410_000)
        self.assertEqual(latest["revision"], 2)
        self.assertIsNone(latest["breakdown"])
        self.assertEqual(latest["committedRevision"], 1)
        for key in ("opportunityId", "agreement", "committedCents", "payments", "recordedCents", "outstandingCents"):
            self.assertEqual(latest[key], first[key], key)

    def test_session_owner_and_current_management_token_are_both_required(self):
        # Connect binds offers to case-sensitive session subjects, not an org or role
        # asserted by the browser. A second account cannot read even with the owner's link.
        tokens = self.create(cashAmount=4500)
        other = self.session("org-a")
        for operation, fields in OPERATIONS.items():
            with self.subTest(operation=operation):
                path = FINANCE + operation
                body = {"ownerToken": tokens["ownerToken"], **fields}
                self.assertFalse(offers.can_open_public_reply("POST", path))
                self.assertEqual(self.recipient.post(path, json=body).status_code, 401)
                self.assertEqual(other.post(path, json=body).status_code, 404)
                self.assertEqual(self.owner.post(path, json={
                    **body, "ownerToken": tokens["recipientToken"],
                }).status_code, 404)
                self.assertEqual(self.owner.post(path, json=body, headers={"origin": "https://other.invalid"}).status_code, 403)
                denied = other.post(path, json={**body, "organizationId": "org-A"})
                self.assertEqual(denied.status_code, 422)
                self.assertNotIn(tokens["ownerToken"], denied.text)
                self.assertNotIn("PRIVATE-", denied.text)
        untouched = self.read_or_record(tokens)
        self.assertIsNone(untouched["breakdown"])
        self.assertIsNone(untouched["agreement"])
        self.assertEqual(untouched["payments"], [])

    def test_application_mounts_finance_routes_but_demo_cannot_access_them(self):
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            from .main import app

            with TestClient(app) as preview:
                token = preview.post(BASE, json={**DRAFT, "cashAmount": 4500}).json()["ownerToken"]
                for operation, fields in OPERATIONS.items():
                    with self.subTest(operation=operation):
                        result = preview.post(FINANCE + operation, json={"ownerToken": token, **fields})
                        self.assertEqual(result.status_code, 403)

    def test_legacy_offer_preserves_unknown_amount_and_sponsor_direction(self):
        tokens = self.create(cashAmount=None)
        summary = self.read_or_record(tokens)
        self.assertEqual((summary["payer"], summary["payee"]), ("partner", "organizer"))
        for key in ("proposedCents", "committedCents", "recordedCents", "outstandingCents"):
            self.assertIsNone(summary[key])
        for key in ("budgetEur", "marginCents", "breakdown", "privateNote"):
            with self.subTest(field=key):
                refused = self.owner.post(BASE, json={**DRAFT, key: "PRIVATE-VALUE"})
                self.assertEqual(refused.status_code, 422)
                self.assertNotIn("PRIVATE-VALUE", refused.text)

    def test_two_owner_tabs_can_open_the_first_summary_of_a_fresh_database(self):
        tokens = self.create(cashAmount=4500)
        start = Barrier(2)

        def read(visitor):
            start.wait(timeout=10)
            return visitor.post(FINANCE + "summary", json={"ownerToken": tokens["ownerToken"]})

        with ThreadPoolExecutor(max_workers=2) as pool:
            first, second = pool.map(read, [self.owner, self.session("org-A")])
        self.assertEqual((first.status_code, second.status_code), (200, 200))
        self.assertEqual(first.json(), second.json())
        with closing(sqlite3.connect(self.db)) as db:
            self.assertIsNone(db.execute("SELECT name FROM sqlite_master WHERE name GLOB 'finance_*'").fetchone())
