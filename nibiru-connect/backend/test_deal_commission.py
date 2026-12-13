"""Two synthetic members + an outsider; Stripe transport never leaves this process."""
import hashlib
import hmac
import json
import os
import sqlite3
import time
import unittest
from unittest.mock import patch

import stripe
from fastapi import HTTPException

from . import deal_commission as commission, test_member_deals as deals

KEY = "sk_test_offline"
SECRET = "whsec_offline"


class SandboxTests(unittest.TestCase):
    def setUp(self):
        clean = patch.dict(os.environ, {"TURSO_DATABASE_URL": "", "TURSO_AUTH_TOKEN": "", "VERCEL": ""})
        clean.start()
        self.addCleanup(clean.stop)
        self.fixture = f = deals.MemberDealTests()
        self.addCleanup(f.doCleanups)
        f.setUp()
        self.seller, self.buyer, self.other = f.artist, f.brand, f.other
        self.payer, self.payee = f.viewers[f.brand], f.viewers[f.artist]
        self.bindings = {}
        with patch.object(commission.stripe, "StripeClient") as provider:
            self.api = provider.return_value.v1.payment_intents
            f.app.include_router(commission.sandbox_router(commission.Sandbox(KEY, SECRET, self.bindings)))
        f.thread()
        self.route = commission.PREFIX + "/" + f.thread_id
        self.intent = self.route + "/intent"

    def agree(self, amount=130_015):
        f = self.fixture
        self.assertEqual(f.action(self.buyer).status_code, 200)
        result = f.action(self.seller, version=1, terms={**deals.TERMS, "feeCents": amount})
        self.assertEqual(result.status_code, 200)
        r = f.action(self.buyer, "accept", 2)
        self.assertEqual(r.status_code, 200)
        self.dossier = r.json()["dossierId"]
        self.payload = {"viewer": self.payer, "dossierId": self.dossier, "acceptedVersion": 2, "expectedFeeBps": 1000}
        self.bindings[self.dossier] = commission.Binding(self.payer, self.payee, "acct_OnlyForTest", 1000)

    def fake_create(self, params, *, options):
        self.obj = {**params, "id": "pi_Offline", "object": "payment_intent", "status": "requires_payment_method",
                    "livemode": False, "client_secret": "fixture-payer-secret"}
        return stripe.StripeObject.construct_from(self.obj, KEY)

    def start(self):
        self.api.create.side_effect = self.fake_create
        r = self.buyer.post(self.intent, json=self.payload)
        self.assertEqual(r.status_code, 200, r.text)
        self.assertIn("no-store", r.headers["cache-control"])
        self.assertEqual(r.json()["state"], "pending")
        self.assertEqual(r.json()["clientSecret"], "fixture-payer-secret")

    def notify(self, kind, event_id, obj, *, secret=SECRET, live=False):
        event = {"id": event_id, "object": "event", "type": kind, "livemode": live, "data": {"object": obj}}
        payload = json.dumps(event).encode()
        at = str(int(time.time()))
        signature = hmac.new(secret.encode(), at.encode() + b"." + payload, hashlib.sha256).hexdigest()
        return self.fixture.login().post(commission.PREFIX + "/webhook", content=payload,
                                         headers={"stripe-signature": f"t={at},v1={signature}"})

    def test_strict_fee_rounding_and_mode(self):
        self.assertEqual(commission.fee_cents(105, 1000), 11)
        for args in ((0, 100), (100, 0), (100, 9999), (50, 1), (100, True),
                     (100.1, 200), (100_000_000, 10), (50, 10_000)):
            with self.assertRaises(HTTPException):
                commission.fee_cents(*args)
        for key in ("sk_live_invalid", "test", "", "sk_test_"):
            with self.assertRaises(ValueError):
                commission.Sandbox(key, SECRET, {})

    def test_accepted_version_only_and_isolated_accounts(self):
        self.assertEqual(self.buyer.get(self.route).status_code, 409)
        self.agree()
        self.assertEqual(self.fixture.login().get(self.route).status_code, 401)
        self.assertEqual(self.other.get(self.route).status_code, 404)
        self.assertEqual(self.seller.post(self.intent, json={**self.payload, "viewer": self.payee}).status_code, 403)
        self.assertEqual(self.buyer.post(self.intent, json={**self.payload, "acceptedVersion": 1}).status_code, 409)
        self.assertEqual(self.buyer.post(self.intent, json={**self.payload, "expectedFeeBps": 12}).status_code, 409)
        for extra in ({"amount": 1}, {"destination": "acct_123"}, {"application_fee_amount": 0}):
            self.assertEqual(self.buyer.post(self.intent, json={**self.payload, **extra}).status_code, 422)
        self.assertEqual(self.buyer.post(self.intent, headers={"Origin": "https://other.invalid"},
                                         json=self.payload).status_code, 403)
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.assertEqual(self.buyer.get(self.route).status_code, 403)
        self.bindings.clear()
        self.assertEqual(self.buyer.post(self.intent, json=self.payload).status_code, 409)
        self.api.create.assert_not_called()

    def test_final_version_quote_and_retry(self):
        self.agree()
        quote = self.buyer.get(self.route).json()
        self.assertEqual(quote["grossCents"], 130_015)
        self.assertEqual(quote["applicationFeeCents"], 13_002)
        self.assertEqual(quote["originalDestinationCents"], 117_013)
        self.assertEqual(quote["currency"], "EUR")
        self.assertEqual(quote["mode"], "test")
        self.start()
        self.assertEqual(self.obj["application_fee_amount"], 13_002)
        self.assertEqual(self.obj["transfer_data"], {"destination": "acct_OnlyForTest"})
        self.assertNotIn(self.payer, str(self.obj))
        self.assertNotIn(self.payee, str(self.obj))
        self.assertNotIn(self.dossier, str(self.obj))
        self.api.retrieve.return_value = stripe.StripeObject.construct_from(self.obj, KEY)
        self.start()
        self.api.create.assert_called_once()
        self.api.retrieve.assert_called_once_with("pi_Offline")
        self.assertNotIn("fixture-payer-secret", self.seller.get(self.route).text)
        self.bindings[self.dossier] = commission.Binding(self.payer, self.payee, "acct_Other", 1000)
        self.assertEqual(self.buyer.post(self.intent, json=self.payload).status_code, 409)

    def test_retry_after_network_failure_reuses_same_provider_key(self):
        self.agree()
        self.api.create.side_effect = stripe.APIConnectionError("offline")
        self.assertEqual(self.buyer.post(self.intent, json=self.payload).status_code, 502)
        self.start()
        self.assertEqual(self.api.create.call_args_list[0], self.api.create.call_args_list[1])

    def test_signed_webhook_no_duplicate_charges_and_cumulative_refunds(self):
        self.agree()
        self.start()
        paid = {**self.obj, "status": "succeeded", "amount_received": 130_015}
        kind = "payment_intent.succeeded"
        self.assertEqual(self.notify(kind, "evt_1", paid, secret="wrong").status_code, 400)
        self.assertEqual(self.notify(kind, "evt_1", paid, live=True).status_code, 400)
        for alteration in ({"amount_received": 1}, {"currency": "usd"}, {"application_fee_amount": 5},
                           {"livemode": True}, {"transfer_data": {"destination": "acct_other"}}):
            self.assertEqual(self.notify(kind, "evt_1", {**paid, **alteration}).status_code, 400)
        self.assertEqual(self.seller.get(self.route).json()["state"], "pending")
        for _ in range(2):
            self.assertEqual(self.notify(kind, "evt_1", paid).status_code, 200)
        self.assertEqual(self.seller.get(self.route).json()["state"], "succeeded")
        self.assertEqual(self.buyer.post(self.intent, json=self.payload).status_code, 409)
        refund = {"object": "charge", "payment_intent": "pi_Offline", "currency": "eur", "livemode": False,
                  "amount": 130_015, "paid": True, "amount_refunded": 10_000}
        self.assertEqual(self.notify("charge.refunded", "evt_2", refund).status_code, 200)
        self.assertEqual(self.seller.get(self.route).json()["state"], "partially_refunded")
        self.assertEqual(self.notify("charge.refunded", "evt_3", {**refund, "amount_refunded": 130_015}).status_code, 200)
        self.assertEqual(self.notify("charge.refunded", "evt_4", refund).status_code, 200)
        self.assertEqual(self.notify(kind, "evt_5", paid).status_code, 200)
        reloaded = self.fixture.login("brand").get(self.route).json()
        self.assertEqual(reloaded["state"], "refunded")
        self.assertEqual(reloaded["refundedCents"], 130_015)
        with sqlite3.connect(self.fixture.db) as db:
            self.assertEqual(db.execute("SELECT COUNT(*) FROM synq_test_charge_events").fetchone()[0], 5)
            self.assertEqual(db.execute("SELECT COUNT(*) FROM synq_test_charges").fetchone()[0], 1)
        self.api.create.assert_called_once()
