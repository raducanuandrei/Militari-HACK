"""Sandbox-shaped Stripe responses and real signed webhook bodies against isolated SQLite."""
import hashlib
import hmac
import json
import os
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import stripe
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from . import billing

ORIGIN = "https://synq.example"
SECRET = "whsec_synthetic_billing"
PREFS = {"role": "festival", "intent": "find_sponsors", "category": "", "city": "Cluj"}
PREFIX = billing.PREFIX


def stripe_object(fields):
    return stripe.StripeObject.construct_from(fields, "sk_test_billing_fixture")


class StripeFixture:
    def __init__(self):
        self.customers = {}
        self.sessions = {}
        self.subscriptions = {}
        self.lists = 0
        self.expired = []
        self.price_reads = []
        self.fail_list = False
        self.v1 = SimpleNamespace(
            customers=SimpleNamespace(create=self.create_customer),
            prices=SimpleNamespace(retrieve=self.price),
            subscriptions=SimpleNamespace(list=self.list_subscriptions),
            checkout=SimpleNamespace(sessions=SimpleNamespace(create=self.create_checkout, retrieve=self.retrieve,
                                                               expire=self.expire)),
            billing_portal=SimpleNamespace(sessions=SimpleNamespace(create=self.create_portal)),
        )

    def price(self, price_id):
        self.price_reads.append(price_id)
        return stripe_object(dict(id=price_id, livemode=False, active=True, type="recurring", currency="eur",
                                  unit_amount=900 if price_id == "price_month" else 9000, billing_scheme="per_unit",
                                  product="prod_synq", tax_behavior="exclusive",
                                  recurring=dict(interval="month" if price_id == "price_month" else "year",
                                                 interval_count=1, usage_type="licensed")))

    def create_customer(self, params, *, options):
        key = options["idempotency_key"]
        self.customers.setdefault(key, stripe_object(dict(id=f"cus_{len(self.customers) + 1}", livemode=False)))
        return self.customers[key]

    def list_subscriptions(self, params):
        self.lists += 1
        if self.fail_list:
            raise stripe.APIConnectionError("synthetic outage")
        rows = self.subscriptions.get(params["customer"], ())
        return SimpleNamespace(auto_paging_iter=lambda: iter(rows))

    def create_checkout(self, params, *, options):
        key = options["idempotency_key"]
        if key not in self.sessions:
            session_id = f"cs_test_{len(self.sessions) + 1}"
            self.sessions[key] = stripe_object({
                "id": session_id, "status": "open", "livemode": False, "customer": params["customer"],
                "mode": params["mode"], "url": "https://checkout.stripe.com/c/pay/" + session_id,
            }), params
        return self.sessions[key][0]

    def retrieve(self, session_id):
        return next(session for session, _ in self.sessions.values() if session["id"] == session_id)

    def expire(self, session_id):
        session = self.retrieve(session_id)
        session["status"] = "expired"
        self.expired.append(session_id)
        return session

    def create_portal(self, params):
        self.portal_params = params
        return stripe_object({"url": "https://billing.stripe.com/p/session/synthetic"})

    def set_subscription(self, customer, status, interval="month", cancel_at=None):
        self.subscriptions[customer] = [stripe_object({
            "customer": customer, "status": status, "livemode": False, "created": 100, "cancel_at": cancel_at,
            "items": {"data": [{"price": {"product": "prod_synq", "recurring": {"interval": interval}},
                                "current_period_end": int(time.time()) + 3600}]},
        })]


class StripeBillingTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        environment = patch.dict(os.environ, {
            "AUTH_DISABLED": "false", "TURSO_DATABASE_URL": "", "TURSO_AUTH_TOKEN": "", "VERCEL": "",
            "NIBIRU_OFFERS_DB": str(Path(temporary.name) / "billing.db"),
            "SYNQ_VERIFIED_PARTNERS": "{}", "NIBIRU_CONTRACT_ORGANIZATIONS": "{}",
            "SYNQ_STRIPE_MODE": "test", "SYNQ_STRIPE_SECRET_KEY": "sk_test_billing_fixture",
            "SYNQ_STRIPE_WEBHOOK_SECRET": SECRET, "SYNQ_STRIPE_PRICE_MONTHLY": "price_month",
            "SYNQ_STRIPE_PRICE_ANNUAL": "price_year", "SYNQ_BILLING_ORIGIN": ORIGIN,
            "SYNQ_STRIPE_PORTAL_CONFIGURATION": "bpc_synq", "SYNQ_STRIPE_AUTOMATIC_TAX": "0",
        })
        environment.start()
        self.addCleanup(environment.stop)
        billing.price_catalog.cache_clear()
        self.addCleanup(billing.price_catalog.cache_clear)
        self.stripe = StripeFixture()
        provider = patch.object(billing, "client", return_value=self.stripe.v1)
        provider.start()
        self.addCleanup(provider.stop)
        self.app = FastAPI()
        self.app.include_router(billing.router)
        self.app.include_router(billing.webhook_router)
        self.app.add_middleware(SessionMiddleware, secret_key="synthetic", https_only=True)

        @self.app.post("/fixture/{subject}")
        def login(subject: str, request: Request):
            request.session["sub"] = subject
            return {}
        self.a, self.b, self.guest = self.login("a"), self.login("b"), self.login()

    def login(self, subject=None):
        api = TestClient(self.app, base_url=ORIGIN, headers={"Origin": ORIGIN})
        self.addCleanup(api.close)
        if subject:
            api.post("/fixture/" + subject)
        return api

    def webhook(self, event_type, customer="cus_1", event_id="evt_test", *, live=False, verified=True, session_id=None):
        raw = json.dumps({
            "id": event_id, "object": "event", "livemode": live, "type": event_type,
            "data": {"object": {"customer": customer, "id": session_id}},
        }).encode()
        timestamp = int(time.time())
        prefix = str(timestamp).encode() + b"." + raw
        digest = hmac.new(SECRET.encode(), prefix, hashlib.sha256).hexdigest() if verified else "bad"
        return self.guest.post(PREFIX + "/webhook", content=raw, headers={"Stripe-Signature": f"t={timestamp},v1={digest}"})

    def test_server_prices_and_checkout_reuse_and_switch(self):
        result = self.a.get(PREFIX)
        self.assertIn("no-store", result.headers["cache-control"])
        self.assertEqual(result.json()["prices"]["year"]["amount"], 9000)
        self.assertNotIn("price_year", result.text)
        self.assertEqual(self.guest.post(PREFIX + "/checkout", json={"interval": "month"}).status_code, 401)
        self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "month", "amount": 1}).status_code, 422)
        self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "month"},
                                     headers={"Origin": "https://other.invalid"}).status_code, 403)

        first = self.a.post(PREFIX + "/checkout", json={"interval": "month", "lang": "ro"})
        self.assertEqual(first.status_code, 200, first.text)
        self.assertEqual(first.json(), self.a.post(PREFIX + "/checkout", json={"interval": "month", "lang": "en"}).json())
        self.assertEqual(len(self.stripe.customers), 1)
        self.assertEqual(len(self.stripe.sessions), 1)
        session, checkout = next(iter(self.stripe.sessions.values()))
        self.assertEqual(checkout["line_items"], [{"price": "price_month", "quantity": 1}])
        self.assertEqual(checkout["locale"], "ro")
        self.assertEqual(checkout["success_url"], ORIGIN + "/?billing=success#billing")
        self.assertEqual(self.a.get(PREFIX).json()["plan"], "free")
        self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "year"}).json()["detail"], "another_checkout_is_open")
        self.assertEqual(self.b.post(PREFIX + "/checkout/reset", json={}).status_code, 200)
        self.assertFalse(self.stripe.expired)
        self.assertEqual(self.a.post(PREFIX + "/checkout/reset", json={}).status_code, 200)
        self.assertEqual(self.stripe.expired, [session["id"]])
        self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "year"}).status_code, 200)

    def test_verified_webhooks_and_portal_and_account_isolation(self):
        self.a.post(PREFIX + "/checkout", json={"interval": "year"})
        self.stripe.set_subscription("cus_1", "active", "year")
        self.assertEqual(self.webhook("checkout.session.completed", verified=False).status_code, 400)
        self.assertEqual(self.webhook("checkout.session.completed", live=True).status_code, 400)
        self.assertEqual(self.a.get(PREFIX).json()["plan"], "free")
        self.stripe.fail_list = True
        self.assertEqual(self.webhook("checkout.session.completed").status_code, 502)
        self.stripe.fail_list = False
        session, _ = next(iter(self.stripe.sessions.values()))
        session["status"] = "complete"
        self.assertEqual(self.webhook("checkout.session.completed", session_id=session["id"]).status_code, 200)
        after = self.stripe.lists
        self.assertEqual(self.webhook("checkout.session.completed", session_id=session["id"]).status_code, 200)
        self.assertEqual(self.stripe.lists, after)
        result = self.a.get(PREFIX).json()
        self.assertEqual((result["plan"], result["interval"], result["checkoutInterval"]), ("pro", "year", None))
        self.assertEqual(self.b.get(PREFIX).json()["plan"], "free")
        self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "month"}).status_code, 409)
        self.assertEqual(self.b.post(PREFIX + "/portal", json={}).status_code, 404)
        self.assertEqual(self.a.post(PREFIX + "/portal", json={"lang": "en"}).status_code, 200)
        self.assertEqual(self.stripe.portal_params, {
            "customer": "cus_1", "return_url": ORIGIN + "/?billing=portal#billing", "locale": "en", "configuration": "bpc_synq",
        })

        self.stripe.set_subscription("cus_1", "past_due")
        self.assertEqual(self.webhook("invoice.payment_failed", event_id="evt_due").status_code, 200)
        self.assertEqual(self.a.get(PREFIX).json()["plan"], "free")
        self.stripe.set_subscription("cus_1", "active", cancel_at=int(time.time()) + 120)
        self.assertEqual(self.webhook("invoice.paid", event_id="evt_renewed").status_code, 200)
        self.assertEqual(self.a.get(PREFIX).json()["plan"], "pro")
        self.assertIsNotNone(self.a.get(PREFIX).json()["cancelAt"])
        self.assertEqual(self.webhook("customer.subscription.deleted", event_id="evt_old").status_code, 200)
        self.assertEqual(self.a.get(PREFIX).json()["plan"], "pro")
        self.stripe.set_subscription("cus_1", "canceled")
        self.assertEqual(self.webhook("customer.subscription.deleted", event_id="evt_cancelled").status_code, 200)
        self.assertEqual(self.a.get(PREFIX).json()["plan"], "free")

    def test_private_saved_searches_enforce_pro_and_limit(self):
        endpoint = PREFIX + "/presets"
        preset = {"name": "Sponsori", "preferences": PREFS}
        self.assertEqual(self.a.post(endpoint, json=preset).status_code, 403)
        self.a.post(PREFIX + "/checkout", json={"interval": "month"})
        self.stripe.set_subscription("cus_1", "active")
        self.webhook("customer.subscription.updated")
        for index in range(billing.MAX_PRESETS):
            body = {**preset, "name": f"Sponsori {index}"}
            response = self.a.post(endpoint, json=body)
            self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(self.a.post(endpoint, json=body).json(), response.json())
        self.assertEqual(self.a.post(endpoint, json=preset).json()["detail"], "saved_search_limit")
        self.assertEqual(len(self.login("a").get(endpoint).json()["items"]), billing.MAX_PRESETS)
        self.assertEqual(self.b.get(endpoint).json()["items"], [])
        item_id = response.json()["id"]
        self.b.post(endpoint + "/delete", json={"id": item_id})
        self.assertEqual(len(self.a.get(endpoint).json()["items"]), billing.MAX_PRESETS)
        self.a.post(endpoint + "/delete", json={"id": item_id})
        self.assertEqual(len(self.a.get(endpoint).json()["items"]), billing.MAX_PRESETS - 1)

    def test_disabled_configuration_and_rate_limit(self):
        with patch.dict(os.environ, {"SYNQ_STRIPE_MODE": "off"}):
            self.assertEqual(self.a.get(PREFIX).json()["mode"], "off")
            self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "year"}).status_code, 503)
        self.assertFalse(self.stripe.sessions)
        with patch.dict(os.environ, {"SYNQ_BILLING_ORIGIN": "https://different.example"}):
            self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "year"}).status_code, 409)
        with patch.object(billing, "CHECKOUT_LIMIT", 1):
            self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "year"}).status_code, 200)
            self.assertEqual(self.a.post(PREFIX + "/checkout/reset", json={}).status_code, 200)
            self.assertEqual(self.a.post(PREFIX + "/checkout", json={"interval": "month"}).status_code, 429)
