"""Opt-in test harness for member deal destination charges. Not mounted in main.

These are immediate destination charges, NOT escrow or conditional settlement.
The test operator binds the accepted dossier to its parties and Stripe account;
a private conversation or an offer does not establish payment direction.
"""
import re
import secrets
import time
from dataclasses import dataclass, field
from typing import Mapping

import stripe
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict
from starlette.concurrency import run_in_threadpool

from . import member_connect, member_deals, offers
from .member_directory import Token

PREFIX = member_connect.PREFIX + "/test-commissions"


@dataclass(frozen=True)
class Binding:
    payer: str
    payee: str
    destination: str
    fee_bps: int


@dataclass(frozen=True)
class Sandbox:
    key: str = field(repr=False)
    webhook_secret: str = field(repr=False)
    bindings: Mapping[str, Binding] = field(repr=False)

    def __post_init__(self):
        if not (re.fullmatch(r"(sk|rk)_test_[a-zA-Z0-9]+", self.key)
                and re.fullmatch(r"whsec_[a-zA-Z0-9]+", self.webhook_secret)):
            raise ValueError("Dedicated Stripe test credentials required.")


class Start(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    viewer: Token
    dossierId: Token
    acceptedVersion: member_deals.VERSION
    expectedFeeBps: int


def fee_cents(amount, bps):
    # The member ledger is strictly EUR cents. Only handle normal card amounts.
    if (type(amount) is not int or not 50 <= amount <= 99_999_999
            or type(bps) is not int or not 0 < bps < 10_000):
        raise HTTPException(422, "test_payment_invalid_amount_or_rate")
    fee = (amount * bps + 5_000) // 10_000
    if not 0 < fee < amount:
        raise HTTPException(422, "test_payment_invalid_fee")
    return fee


def _prepare(db):
    db.execute("""CREATE TABLE IF NOT EXISTS synq_test_charges (
        dossier TEXT PRIMARY KEY NOT NULL, nonce TEXT UNIQUE NOT NULL, created INTEGER NOT NULL,
        payer TEXT NOT NULL, payee TEXT NOT NULL, destination TEXT NOT NULL,
        gross INTEGER NOT NULL, bps INTEGER NOT NULL, fee INTEGER NOT NULL,
        intent TEXT UNIQUE, paid INTEGER NOT NULL DEFAULT 0, refunded INTEGER NOT NULL DEFAULT 0
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS synq_test_charge_events (
        id TEXT PRIMARY KEY NOT NULL, intent TEXT NOT NULL)""")


def _payment(db, thread_id, viewer, cfg, *, reserve=True):
    if db is None:
        raise HTTPException(404, "member_not_found")
    thread = member_deals.thread_for(db, thread_id, viewer)
    dossier = member_deals.dossier_for(db, thread_id)
    if not dossier:
        raise HTTPException(409, "accepted_deal_required")
    binding = cfg.bindings.get(dossier["dossier"])
    if (not binding or binding.payer == binding.payee
            or {binding.payer, binding.payee} != {thread["author"], thread["holder"]}
            or not re.fullmatch(r"acct_[a-zA-Z0-9]+", binding.destination)):
        raise HTTPException(409, "test_payment_binding_required")
    gross = member_deals.Terms.model_validate_json(dossier["terms"]).feeCents
    fee = fee_cents(gross, binding.fee_bps)
    expected = (binding.payer, binding.payee, binding.destination, gross, binding.fee_bps, fee)
    keys = ("payer", "payee", "destination", "gross", "bps", "fee")
    if reserve:
        db.execute("""INSERT INTO synq_test_charges (dossier, nonce, created, payer, payee, destination, gross, bps, fee)
                      VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(dossier) DO NOTHING""",
                   (dossier["dossier"], secrets.token_urlsafe(24), int(time.time()), *expected))
    row = None
    if reserve or db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_test_charges'").fetchone():
        row = db.execute("SELECT * FROM synq_test_charges WHERE dossier=?", (dossier["dossier"],)).fetchone()
    if not row and not reserve:
        return dossier, dict(zip(keys, expected), intent=None, paid=0, refunded=0)
    if not row or tuple(row[key] for key in keys) != expected:
        raise HTTPException(409, "test_payment_binding_changed")
    return dossier, row


def _summary(row):
    state = "pending" if row["intent"] else "quoted"
    if row["paid"]:
        state = "succeeded"
    if row["refunded"]:
        state = "refunded" if row["refunded"] == row["gross"] else "partially_refunded"
    return {"mode": "test", "state": state, "currency": "EUR", "grossCents": row["gross"],
            "feeBps": row["bps"], "applicationFeeCents": row["fee"],
            "originalDestinationCents": row["gross"] - row["fee"], "refundedCents": row["refunded"]}


def _intent(api, row):
    try:
        if row["intent"]:
            obj = api.retrieve(row["intent"]).to_dict()
        else:
            # Stripe may drop an idempotency key after 24 h. Never post a new
            # charge against an old unknown result: reconcile manually first.
            if time.time() - row["created"] >= 23 * 3600:
                raise HTTPException(409, "test_payment_reconcile_first")
            params = {"amount": row["gross"], "currency": "eur", "payment_method_types": ["card"],
                      "application_fee_amount": row["fee"], "transfer_data": {"destination": row["destination"]},
                      "metadata": {"synq_test_charge": row["nonce"]}}
            obj = api.create(params, options={"idempotency_key": "synq-test-charge-" + row["nonce"]}).to_dict()
    except stripe.StripeError:
        raise HTTPException(502, "test_payment_provider_unavailable") from None
    if not _matches_intent(row, obj) or not re.fullmatch(r"pi_[a-zA-Z0-9]+", str(obj.get("id"))):
        raise HTTPException(502, "test_payment_unexpected_response")
    return obj


def _matches_intent(row, obj):
    return (obj.get("livemode") is False and obj.get("object") == "payment_intent"
            and (row["intent"] is None or obj.get("id") == row["intent"])
            and obj.get("currency") == "eur" and obj.get("amount") == row["gross"]
            and obj.get("application_fee_amount") == row["fee"]
            and (obj.get("transfer_data") or {}).get("destination") == row["destination"]
            and (obj.get("metadata") or {}).get("synq_test_charge") == row["nonce"])


def _consume(event):
    kind = event.get("type")
    if kind not in {"payment_intent.succeeded", "charge.refunded"}:
        return
    obj = (event.get("data") or {}).get("object")
    if not isinstance(obj, dict) or obj.get("livemode") is not False:
        raise HTTPException(400, "test_event_invalid")
    success = kind == "payment_intent.succeeded"
    intent_id = obj.get("id" if success else "payment_intent")
    if not isinstance(intent_id, str):
        raise HTTPException(400, "test_event_invalid")
    with member_connect._store(write=True) as db:
        _prepare(db)
        row = db.execute("SELECT * FROM synq_test_charges WHERE intent=?", (intent_id,)).fetchone()
        if not row:
            # Not our intent. We never expose the client secret until binding is committed.
            return
        if db.execute("SELECT 1 FROM synq_test_charge_events WHERE id=?", (event["id"],)).fetchone():
            return
        if success:
            if (not _matches_intent(row, obj) or obj.get("amount_received") != row["gross"]
                    or obj.get("status") != "succeeded"):
                raise HTTPException(400, "test_event_mismatch")
            db.execute("UPDATE synq_test_charges SET paid=1 WHERE intent=?", (intent_id,))
        else:
            amount = obj.get("amount_refunded")
            if (obj.get("object") != "charge" or obj.get("currency") != "eur" or obj.get("paid") is not True
                    or obj.get("amount") != row["gross"] or type(amount) is not int or not 0 < amount <= row["gross"]):
                raise HTTPException(400, "test_event_mismatch")
            # amount_refunded is cumulative. An old partial refund cannot undo a
            # full refund, even when Stripe delivers events out of order.
            db.execute("UPDATE synq_test_charges SET paid=1, refunded=max(refunded,?) WHERE intent=?",
                       (amount, intent_id))
        db.execute("INSERT INTO synq_test_charge_events VALUES(?,?)", (event["id"], intent_id))


def sandbox_router(cfg: Sandbox) -> APIRouter:
    """Explicit test-only factory, separate credentials from recurring subscriptions."""
    api = stripe.StripeClient(cfg.key, max_network_retries=1,
                              http_client=stripe.HTTPXClient(timeout=7, allow_sync_methods=True)).v1.payment_intents
    parent = APIRouter(prefix=PREFIX)
    private = APIRouter(route_class=offers.PrivateOfferRoute)

    @private.get("/{thread_id}")
    def quote(thread_id: Token, request: Request, response: Response):
        viewer, _ = member_connect._context(request, response)
        with member_connect._store() as db:
            dossier, row = _payment(db, thread_id, viewer, cfg, reserve=False)
            return {**_summary(row), "dossierId": dossier["dossier"], "acceptedVersion": dossier["version"],
                    "isPayer": viewer == row["payer"]}

    @private.post("/{thread_id}/intent")
    def start(thread_id: Token, body: Start, request: Request, response: Response):
        viewer, _ = member_connect._context(request, response)
        if body.viewer != viewer:
            raise HTTPException(403, "test_payment_viewer_changed")
        with member_connect._store(write=True) as db:
            _prepare(db)
            dossier, row = _payment(db, thread_id, viewer, cfg)
            if viewer != row["payer"]:
                raise HTTPException(403, "test_payment_payer_only")
            if (body.dossierId != dossier["dossier"] or body.acceptedVersion != dossier["version"]
                    or body.expectedFeeBps != row["bps"] or row["paid"]):
                raise HTTPException(409, "test_payment_refresh")
        obj = _intent(api, row)
        with member_connect._store(write=True) as db:
            db.execute("UPDATE synq_test_charges SET intent=? WHERE nonce=? AND intent IS NULL",
                       (obj["id"], row["nonce"]))
            current = db.execute("SELECT * FROM synq_test_charges WHERE nonce=?", (row["nonce"],)).fetchone()
            if current["intent"] != obj["id"] or current["paid"]:
                raise HTTPException(409, "test_payment_refresh")
            if obj.get("status") not in {"requires_payment_method", "requires_confirmation", "requires_action"}:
                return _summary(current)
            return {**_summary(current), "clientSecret": obj["client_secret"]}

    parent.include_router(private)

    @parent.post("/webhook")
    async def webhook(request: Request):
        raw = bytearray()
        async for part in request.stream():
            if len(raw) + len(part) > 256_000:
                raise HTTPException(413, "test_event_too_large")
            raw.extend(part)
        try:
            event = stripe.Webhook.construct_event(bytes(raw), request.headers.get("stripe-signature", ""),
                                                   cfg.webhook_secret).to_dict()
        except (ValueError, stripe.SignatureVerificationError, AttributeError, KeyError, TypeError):
            raise HTTPException(400, "test_event_invalid") from None
        if event.get("livemode") is not False or event.get("account") or not re.fullmatch(
                r"evt_[a-zA-Z0-9]+", str(event.get("id"))):
            raise HTTPException(400, "test_event_invalid")
        await run_in_threadpool(_consume, event)
        return {"received": True}

    return parent
