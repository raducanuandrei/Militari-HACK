"""Finance invariants at the authenticated HTTP boundary, backed by real SQLite."""
import os
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from . import finance
from .test_offers import BASE, DRAFT, client

AGREEMENT = dict(reference="AG-001", amountCents=426_000, currency="EUR",
                 confirmedOn="2025-11-18", confirmedExternally=True)
PAYMENT = dict(reference="PAY-001", amountCents=100_001, currency="EUR", paidOn="2025-11-19")
PRICE = dict(baseCents=300_000, rightsCents=105_000, exclusivityCents=45_000, otherCents=0)


class LedgerTests(unittest.TestCase):
    def setUp(self):
        self.db = Path(self.enterContext(tempfile.TemporaryDirectory())) / "offers.sqlite3"
        self.enterContext(patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db)}))
        self.owner = self.tab()
        self.token = self.offer(4500)

    def tab(self):
        visitor = self.enterContext(client())
        visitor.app.include_router(finance.router)
        self.assertEqual(visitor.post("/fixture/user-1").status_code, 200)
        return visitor

    def offer(self, amount):
        response = self.owner.post(BASE, json={**DRAFT, "cashAmount": amount})
        self.assertEqual(response.status_code, 201)
        return response.json()["ownerToken"]

    def post(self, operation="summary", fields=None, *, status=200, token=None, tab=None):
        response = (tab or self.owner).post(finance.FINANCE_PREFIX + "/" + operation,
            json={"ownerToken": token or self.token, **(fields or {})})
        self.assertEqual(response.status_code, status, response.text)
        self.assertNotIn(self.token, response.text)
        return response.json()

    def test_exact_cents_and_price_reconciliation(self):
        for euros, cents in [(0, 0), (0.29, 29), (1.15, 115), (9_999_999.99, 999_999_999)]:
            with self.subTest(euros=euros):
                self.assertEqual(self.post(token=self.offer(euros))["proposedCents"], cents)
        for changes in ({"otherCents": 1}, {"baseCents": None}, {"baseCents": 300000.0},
                        {"otherCents": False}, {"otherCents": -1}, {"marginCents": 20}):
            with self.subTest(changes=changes):
                self.post("breakdown", {**PRICE, **changes}, status=422)
        first = self.post("breakdown", PRICE)
        self.assertEqual(first["proposedCents"], 450_000)
        self.assertEqual(first["breakdown"], PRICE)
        self.assertEqual(self.post("breakdown", PRICE), first)
        other_split = {**PRICE, "rightsCents": 0, "otherCents": 105_000}
        self.post("breakdown", other_split, status=409)
        self.assertEqual(self.post(), first)
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT total_cents, typeof(total_cents), currency FROM finance_breakdowns")
                             .fetchone(), (450_000, "integer", "EUR"))
        self.assertNotIn(self.token.encode(), self.db.read_bytes())

    def test_quote_with_unpriced_line_has_no_total(self):
        token = self.offer(None)
        partial = {**PRICE, "rightsCents": None}
        self.post("breakdown", PRICE, status=422, token=token)
        self.post("breakdown", {**partial, "baseCents": finance.MAX_CENTS}, status=422, token=token)
        saved = self.post("breakdown", partial, token=token)
        self.assertIsNone(saved["proposedCents"])
        self.assertEqual(saved["breakdown"], partial)
        self.assertEqual(self.post(token=token), saved)

    def test_manual_evidence_cannot_be_faked_by_flags_or_mixed_currencies(self):
        for endpoint, entry, date_field in (("payments", PAYMENT, "paidOn"),
                                            ("agreements", AGREEMENT, "confirmedOn")):
            for field in entry:
                self.post(endpoint, {k: v for k, v in entry.items() if k != field}, status=422)
            for changes in ({"amountCents": False}, {"amountCents": -1}, {"amountCents": 1.99},
                            {"amountCents": "1"}, {"amountCents": finance.MAX_CENTS + 1},
                            {"currency": "RON"}, {"currency": "USD"}, {"reference": " "},
                            {"reference": "\u200b"}, {"reference": "a" * 121},
                            {date_field: "2025-02-29"}, {date_field: "9999-12-31"}, {date_field: "20251120"},
                            {"verified": True}, {"revision": 1}, {"payer": "organizer"}):
                with self.subTest(endpoint=endpoint, changes=changes):
                    self.post(endpoint, {**entry, **changes}, status=422)
        for invalid in [False, 1, "true", None]:
            self.post("agreements", {**AGREEMENT, "confirmedExternally": invalid}, status=422)
        self.post("payments", {**PAYMENT, "amountCents": 0}, status=422)
        result = self.post()
        self.assertIsNone(result["committedCents"])
        self.assertIsNone(result["recordedCents"])
        self.assertIsNone(result["outstandingCents"])

    def test_bounded_private_json_protocol_never_echoes_request_data(self):
        url = finance.FINANCE_PREFIX + "/payments"
        private = '{"ownerToken":"' + self.token + '","reference":"PRIVATE"'
        for content, mime, status in [(private, "application/json", 422),
                                      (private + " " * 16384, "application/json", 413),
                                      (private, "text/plain", 415)]:
            result = self.owner.post(url, content=content, headers={"content-type": mime})
            self.assertEqual(result.status_code, status)
            self.assertEqual(result.headers["cache-control"], "no-store, private")
            self.assertNotIn(self.token, result.text)
            self.assertNotIn("PRIVATE", result.text)
        self.assertEqual(self.owner.post(url, json={"ownerToken": self.token, **PAYMENT},
                                         headers={"sec-fetch-site": "cross-site"}).status_code, 403)
        self.assertEqual(self.post()["payments"], [])

    def test_payment_independent_of_agreement_and_overpayment_does_not_create_debt(self):
        early = self.post("payments", PAYMENT)
        self.assertEqual(early["recordedCents"], 100_001)
        self.assertIsNone(early["committedCents"])
        self.assertIsNone(early["outstandingCents"])
        first = self.post("agreements", AGREEMENT)
        self.assertEqual(first["proposedCents"], 450_000)
        self.assertEqual(first["committedCents"], 426_000)
        self.assertEqual(first["outstandingCents"], 325_999)
        self.assertEqual(first["agreement"]["source"], "manual")
        self.assertEqual(first["agreement"]["confirmedOn"], AGREEMENT["confirmedOn"])
        self.assertEqual(self.post("agreements", AGREEMENT), first)
        self.post("agreements", {**AGREEMENT, "reference": "AG-002"}, status=409)
        self.post("payments", {**PAYMENT, "amountCents": 11}, status=409)
        last = self.post("payments", {**PAYMENT, "reference": "PAY-002", "amountCents": 326_000})
        self.assertEqual(last["recordedCents"], 426_001)
        self.assertEqual(last["outstandingCents"], 0)
        self.assertEqual(last["committedCents"], 426_000)
        self.assertEqual(self.post(tab=self.tab()), last)
        self.assertNotIn(self.token.encode(), self.db.read_bytes())

    def test_concurrent_retries_record_once_per_opportunity(self):
        tabs = [self.owner, self.tab()]
        with ThreadPoolExecutor(max_workers=2) as pool:
            for endpoint, request in [("payments", PAYMENT), ("agreements", AGREEMENT)]:
                results = list(pool.map(lambda tab: self.post(endpoint, request, tab=tab), tabs))
                self.assertEqual(results[0], results[1])
        current = self.post()
        self.assertEqual(len(current["payments"]), 1)
        self.assertEqual(current["recordedCents"], PAYMENT["amountCents"])
        second = self.post("payments", PAYMENT, token=self.offer(4500))
        self.assertNotEqual(second["opportunityId"], current["opportunityId"])
        self.assertIsNone(second["committedCents"])
        self.assertEqual(self.post(), current)
