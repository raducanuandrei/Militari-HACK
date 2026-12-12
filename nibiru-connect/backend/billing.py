"""Account subscriptions. Stripe owns payment data and is authoritative for subscription state."""
import hashlib
import os
import re
import secrets
import time
from dataclasses import dataclass, field
from functools import lru_cache
from typing import Literal
from urllib.parse import urlsplit

import stripe
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from starlette.concurrency import run_in_threadpool

from .account_profile import DiscoveryPreferences, _clean
from .billing_store import account, billing_db, read_account
from .member_connect import _context
from .offers import PrivateOfferRoute

PREFIX = "/api/v1/partners/billing"
WEBHOOK_PATH = PREFIX + "/webhook"
router = APIRouter(prefix=PREFIX, route_class=PrivateOfferRoute)
webhook_router = APIRouter(prefix=PREFIX)
INTERVALS = {"month", "year"}
ENTITLED = {"active", "trialing"}
MANAGED = ENTITLED | {"past_due", "unpaid", "incomplete", "paused"}
EVENTS = {
    "checkout.session.completed", "checkout.session.expired",
    "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
    "customer.subscription.paused", "customer.subscription.resumed",
    "invoice.paid", "invoice.payment_failed",
}
MAX_PRESETS = 10
CHECKOUT_LIMIT = 8
CHECKOUT_TTL = 2 * 60 * 60


@dataclass(frozen=True)
class Settings:
    mode: str
    key: str = field(repr=False)
    webhook_secret: str = field(repr=False)
    origin: str
    monthly: str
    annual: str
    portal: str
    automatic_tax: bool

    @property
    def live(self):
        return self.mode == "live"

    @property
    def return_url(self):
        return self.origin + "/#billing"


def settings():
    mode = os.getenv("SYNQ_STRIPE_MODE", "off").strip()
    if mode == "off" or os.getenv("AUTH_DISABLED", "false").lower() == "true":
        return None
    key = os.getenv("SYNQ_STRIPE_SECRET_KEY", "").strip()
    secret = os.getenv("SYNQ_STRIPE_WEBHOOK_SECRET", "").strip()
    origin = os.getenv("SYNQ_BILLING_ORIGIN", "").strip().rstrip("/")
    monthly = os.getenv("SYNQ_STRIPE_PRICE_MONTHLY", "").strip()
    annual = os.getenv("SYNQ_STRIPE_PRICE_ANNUAL", "").strip()
    portal = os.getenv("SYNQ_STRIPE_PORTAL_CONFIGURATION", "").strip()
    tax = os.getenv("SYNQ_STRIPE_AUTOMATIC_TAX", "0").strip()
    try:
        url = urlsplit(origin)
        valid_origin = (
            origin == f"{url.scheme}://{url.netloc}" and url.hostname and url.port != 0
            and not (url.username or url.password or re.search(r"\s", origin))
            and (url.scheme == "https" or (
                mode == "test" and url.scheme == "http" and url.hostname in ("localhost", "127.0.0.1", "::1")
            ))
        )
    except ValueError:
        valid_origin = False
    if (mode not in {"test", "live"} or not key.startswith((f"sk_{mode}_", f"rk_{mode}_"))
            or not secret.startswith("whsec_") or not valid_origin
            or not re.fullmatch(r"price_[A-Za-z0-9]+", monthly)
            or not re.fullmatch(r"price_[A-Za-z0-9]+", annual) or monthly == annual
            or (portal and not re.fullmatch(r"bpc_[A-Za-z0-9]+", portal)) or tax not in {"0", "1"}):
        raise HTTPException(503, "billing_configuration_unavailable")
    return Settings(mode, key, secret, origin, monthly, annual, portal, tax == "1")


def require_settings():
    cfg = settings()
    if cfg is None:
        raise HTTPException(503, "billing_disabled")
    return cfg


def checkout_settings(request):
    cfg = require_settings()
    if str(request.base_url).rstrip("/") != cfg.origin:
        raise HTTPException(409, "billing_origin_mismatch")
    return cfg


def client(cfg):
    return stripe.StripeClient(cfg.key, max_network_retries=1, http_client=stripe.RequestsClient(timeout=7)).v1


def stripe_call(call, *args, **kwargs):
    try:
        return call(*args, **kwargs)
    except stripe.StripeError:
        raise HTTPException(502, "stripe_unavailable") from None


@lru_cache(maxsize=24)
def price_catalog(cfg, time_bucket):
    api = client(cfg)
    prices = {}
    product = None
    for interval, expected_id in (("month", cfg.monthly), ("year", cfg.annual)):
        price = stripe_call(api.prices.retrieve, expected_id).to_dict()
        recurring = price.get("recurring") or {}
        amount = price.get("unit_amount")
        current_product = price.get("product")
        if (price.get("id") != expected_id or price.get("livemode") != cfg.live or not price.get("active")
                or price.get("currency") != "eur" or type(amount) is not int or amount <= 0
                or price.get("billing_scheme") != "per_unit" or price.get("type") != "recurring"
                or recurring.get("interval") != interval or recurring.get("interval_count") != 1
                or recurring.get("usage_type") != "licensed" or not isinstance(current_product, str)
                or (product is not None and product != current_product)):
            raise HTTPException(503, "stripe_price_configuration_invalid")
        product = current_product
        prices[interval] = {
            "id": expected_id, "amount": amount, "currency": "EUR",
            "taxBehavior": price.get("tax_behavior") or "unspecified",
        }
    return product, prices


def catalog(cfg):
    return price_catalog(cfg, int(time.time()) // 300)


def owner_for(request, response):
    _context(request, response)
    # A change in the organisation mapping must not remove access to the billing portal.
    return hashlib.sha256(("synq:billing:v1:" + request.session["sub"]).encode()).hexdigest()


def entitled(row):
    return bool(row and row["status"] in ENTITLED and row["period_end"]
                and min(row["period_end"], row["cancel_at"] or row["period_end"]) > int(time.time()))


def summary(cfg, row, prices=None):
    return {
        "enabled": cfg is not None,
        "mode": cfg.mode if cfg else "off",
        "plan": "pro" if entitled(row) else "free",
        "status": row["status"] if row else None,
        "interval": row["interval"] if row else None,
        "periodEnd": row["period_end"] if row else None,
        "cancelAt": row["cancel_at"] if row else None,
        "canManage": row is not None and row["status"] is not None,
        "checkoutInterval": row["checkout_interval"] if row and (row["checkout_expires"] or 0) > time.time() else None,
        "prices": {interval: {key: value for key, value in price.items() if key != "id"}
                   for interval, price in (prices or {}).items()},
        "presetLimit": MAX_PRESETS,
    }


def ensure_customer(cfg, owner):
    row = read_account(cfg.mode, owner)
    if row:
        return row
    customer = stripe_call(client(cfg).customers.create, {}, options={"idempotency_key": f"synq-customer-{owner}"}).to_dict()
    if not isinstance(customer.get("id"), str) or not customer["id"].startswith("cus_") or customer.get("livemode") != cfg.live:
        raise HTTPException(502, "stripe_unavailable")
    with billing_db(write=True) as db:
        db.execute("""INSERT INTO synq_billing_accounts (mode, owner, customer) VALUES (?,?,?)
                      ON CONFLICT(mode, owner) DO NOTHING""", (cfg.mode, owner, customer["id"]))
        return account(db, cfg.mode, owner)


def provider_subscription(cfg, customer, product):
    subscriptions = stripe_call(client(cfg).subscriptions.list, {
        "customer": customer, "status": "all", "limit": 25,
    })
    candidates = []
    try:
        for item_subscription in subscriptions.auto_paging_iter():
            subscription = item_subscription.to_dict()
            if subscription.get("customer") != customer or subscription.get("livemode") != cfg.live:
                continue
            for item in (subscription.get("items") or {}).get("data", []):
                price = item.get("price") or {}
                recurring = price.get("recurring") or {}
                if price.get("product") != product or recurring.get("interval") not in INTERVALS:
                    continue
                end = item.get("current_period_end") or subscription.get("current_period_end")
                cancel_at = subscription.get("cancel_at") or (end if subscription.get("cancel_at_period_end") else None)
                status = subscription.get("status")
                if subscription.get("pause_collection") and status in ENTITLED:
                    status = "paused"
                snapshot = (status, recurring["interval"], end, cancel_at)
                rank = (status in ENTITLED, status in MANAGED, subscription.get("created") or 0, end or 0)
                candidates.append((rank, snapshot))
    except stripe.StripeError:
        raise HTTPException(502, "stripe_unavailable") from None
    return max(candidates, key=lambda match: match[0])[1] if candidates else (None, None, None, None)


def reconcile(cfg, owner, product, *, cooldown=False):
    for _ in range(3):
        before = read_account(cfg.mode, owner)
        if before is None or (cooldown and before["synced_at"] >= time.time() - 6):
            return before
        snapshot = provider_subscription(cfg, before["customer"], product)
        with billing_db(write=True) as db:
            current = account(db, cfg.mode, owner)
            if current["revision"] != before["revision"]:
                continue
            db.execute("""UPDATE synq_billing_accounts SET status=?, interval=?, period_end=?, cancel_at=?,
                          revision=revision+1, synced_at=? WHERE mode=? AND owner=?""",
                       (*snapshot, int(time.time()), cfg.mode, owner))
            return account(db, cfg.mode, owner)
    raise HTTPException(503, "billing_sync_busy")


def clear_checkout(cfg, owner, key):
    with billing_db(write=True) as db:
        db.execute("""UPDATE synq_billing_accounts SET checkout_key=NULL, checkout_price=NULL,
                      checkout_interval=NULL, checkout_locale=NULL, checkout_expires=NULL, checkout_id=NULL
                      WHERE mode=? AND owner=? AND checkout_key=?""", (cfg.mode, owner, key))


def reserve_checkout(cfg, owner, interval, locale, price):
    now = int(time.time())
    with billing_db(write=True) as db:
        row = account(db, cfg.mode, owner)
        open_attempt = row["checkout_key"] and row["checkout_expires"] > now
        if row["status"] in MANAGED and not (row["status"] == "incomplete" and open_attempt):
            raise HTTPException(409, "subscription_already_exists")
        if not open_attempt:
            within_window = row["checkout_window"] > now - 3600
            attempts = row["checkout_count"] if within_window else 0
            if attempts >= CHECKOUT_LIMIT:
                raise HTTPException(429, "checkout_rate_limited", headers={"Retry-After": str(row["checkout_window"] + 3600 - now)})
            db.execute("""UPDATE synq_billing_accounts SET checkout_key=?, checkout_price=?, checkout_interval=?,
                          checkout_locale=?, checkout_expires=?, checkout_id=NULL, checkout_window=?, checkout_count=?
                          WHERE mode=? AND owner=?""",
                       (secrets.token_urlsafe(24), price, interval, locale, now + CHECKOUT_TTL,
                        row["checkout_window"] if within_window else now, attempts + 1, cfg.mode, owner))
            row = account(db, cfg.mode, owner)
        if row["checkout_interval"] != interval:
            raise HTTPException(409, "another_checkout_is_open")
        return row


def checkout_session(cfg, owner, row):
    api = client(cfg).checkout.sessions
    if row["checkout_id"]:
        session = stripe_call(api.retrieve, row["checkout_id"]).to_dict()
    else:
        params = {
            "mode": "subscription",
            "customer": row["customer"],
            "line_items": [{"price": row["checkout_price"], "quantity": 1}],
            "payment_method_types": ["card"],
            "locale": row["checkout_locale"],
            "success_url": cfg.origin + "/?billing=success#billing",
            "cancel_url": cfg.origin + "/?billing=cancelled#billing",
            "expires_at": row["checkout_expires"],
        }
        if cfg.automatic_tax:
            params.update(automatic_tax={"enabled": True}, customer_update={"address": "auto"},
                          billing_address_collection="required")
        session = stripe_call(api.create, params, options={"idempotency_key": "synq-checkout-" + row["checkout_key"]}).to_dict()
    if (session.get("customer") != row["customer"] or session.get("livemode") != cfg.live
            or session.get("mode") != "subscription" or not isinstance(session.get("id"), str)):
        raise HTTPException(502, "stripe_unavailable")
    if not row["checkout_id"]:
        with billing_db(write=True) as db:
            current = account(db, cfg.mode, owner)
            if current["checkout_key"] != row["checkout_key"]:
                raise HTTPException(409, "checkout_changed")
            db.execute("""UPDATE synq_billing_accounts SET checkout_id=? WHERE mode=? AND owner=?""",
                       (session["id"], cfg.mode, owner))
    return session


def hosted_url(value, hostname):
    if isinstance(value, str) and value.startswith(f"https://{hostname}/") and not re.search(r"[\r\n\t]", value):
        return value
    raise HTTPException(502, "stripe_unavailable")


class BillingInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    lang: Literal["ro", "en"] = "ro"


class CheckoutInput(BillingInput):
    interval: Literal["month", "year"]


@router.get("")
def get_billing(request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = settings()
    return summary(cfg, read_account(cfg.mode, owner) if cfg else None, catalog(cfg)[1] if cfg else None)


@router.post("/sync")
def sync_billing(body: BillingInput, request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = require_settings()
    product, prices = catalog(cfg)
    return summary(cfg, reconcile(cfg, owner, product, cooldown=True), prices)


@router.post("/checkout")
def checkout(body: CheckoutInput, request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = checkout_settings(request)
    product, prices = catalog(cfg)
    ensure_customer(cfg, owner)
    reconcile(cfg, owner, product)
    for _ in range(2):
        row = reserve_checkout(cfg, owner, body.interval, body.lang, prices[body.interval]["id"])
        session = checkout_session(cfg, owner, row)
        if session.get("status") == "open":
            return {"url": hosted_url(session.get("url"), "checkout.stripe.com")}
        if session.get("status") != "expired":
            raise HTTPException(409, "checkout_awaiting_confirmation")
        clear_checkout(cfg, owner, row["checkout_key"])
    raise HTTPException(409, "checkout_changed")


@router.post("/checkout/reset")
def reset_checkout(body: BillingInput, request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = checkout_settings(request)
    row = read_account(cfg.mode, owner)
    if row is None or not row["checkout_key"]:
        return {"ok": True}
    if row["status"] in MANAGED:
        raise HTTPException(409, "subscription_already_exists")
    if row["checkout_expires"] > time.time():
        session = checkout_session(cfg, owner, row)
        if session.get("status") == "open":
            session = stripe_call(client(cfg).checkout.sessions.expire, session["id"]).to_dict()
        if session.get("status") != "expired":
            raise HTTPException(409, "checkout_awaiting_confirmation")
    clear_checkout(cfg, owner, row["checkout_key"])
    return {"ok": True}


@router.post("/portal")
def portal(body: BillingInput, request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = checkout_settings(request)
    row = read_account(cfg.mode, owner)
    if row is None or row["status"] is None:
        raise HTTPException(404, "billing_account_not_found")
    params = {"customer": row["customer"], "return_url": cfg.origin + "/?billing=portal#billing", "locale": body.lang}
    if cfg.portal:
        params["configuration"] = cfg.portal
    result = stripe_call(client(cfg).billing_portal.sessions.create, params).to_dict()
    return {"url": hosted_url(result.get("url"), "billing.stripe.com")}


def consume_event(cfg, event):
    event_type = event.get("type")
    if event_type not in EVENTS:
        return
    customer = event["data"]["object"].get("customer")
    if not isinstance(customer, str) or not customer.startswith("cus_"):
        return
    with billing_db() as db:
        if db is None or db.execute("SELECT 1 FROM synq_billing_events WHERE mode=? AND id=?",
                                    (cfg.mode, event["id"])).fetchone():
            return
        row = db.execute("SELECT owner FROM synq_billing_accounts WHERE mode=? AND customer=?",
                         (cfg.mode, customer)).fetchone()
    if row is None:
        return
    subscription = None
    if event_type != "checkout.session.expired":
        subscription = reconcile(cfg, row["owner"], catalog(cfg)[0])
    with billing_db(write=True) as db:
        if event_type == "checkout.session.expired" or (event_type == "checkout.session.completed"
                                                        and subscription and subscription["status"] in ENTITLED):
            db.execute("""UPDATE synq_billing_accounts SET checkout_key=NULL, checkout_price=NULL,
                          checkout_interval=NULL, checkout_locale=NULL, checkout_expires=NULL, checkout_id=NULL
                          WHERE mode=? AND owner=? AND checkout_id=?""",
                       (cfg.mode, row["owner"], event["data"]["object"].get("id")))
        db.execute("INSERT OR IGNORE INTO synq_billing_events VALUES (?,?)", (cfg.mode, event["id"]))


@webhook_router.post("/webhook")
async def stripe_webhook(request: Request):
    cfg = require_settings()
    signature = request.headers.get("stripe-signature")
    if not signature:
        raise HTTPException(400, "stripe_signature_required")
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > 256_000:
            raise HTTPException(413, "stripe_payload_too_large")
        payload.extend(chunk)
    try:
        event = stripe.Webhook.construct_event(bytes(payload), signature, cfg.webhook_secret).to_dict()
    except (ValueError, stripe.SignatureVerificationError):
        raise HTTPException(400, "stripe_signature_invalid") from None
    if event.get("livemode") != cfg.live or not str(event.get("id", "")).startswith("evt_"):
        raise HTTPException(400, "stripe_event_invalid")
    await run_in_threadpool(consume_event, cfg, event)
    return {"received": True}


class PresetInput(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    name: str = Field(min_length=1, max_length=60)
    preferences: DiscoveryPreferences

    @field_validator("name")
    @classmethod
    def clean_name(cls, value):
        value = _clean(value, 60)
        if not value:
            raise ValueError("Missing name")
        return value


class DeletePreset(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{20,50}$")


def presets_for(db, mode, owner):
    rows = db.execute("""SELECT id, name, preferences FROM synq_billing_presets
                         WHERE mode=? AND owner=? ORDER BY created DESC, id""", (mode, owner))
    try:
        return [{"id": row["id"], "name": row["name"],
                 "preferences": DiscoveryPreferences.model_validate_json(row["preferences"])} for row in rows]
    except ValidationError:
        raise HTTPException(503, "saved_searches_unavailable") from None


@router.get("/presets")
def presets(request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = settings()
    if not cfg:
        return {"enabled": False, "pro": False, "items": [], "limit": MAX_PRESETS}
    with billing_db() as db:
        pro = entitled(account(db, cfg.mode, owner))
        return {"enabled": True, "pro": pro, "items": presets_for(db, cfg.mode, owner) if pro else [], "limit": MAX_PRESETS}


@router.post("/presets")
def save_preset(body: PresetInput, request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = require_settings()
    encoded = body.preferences.model_dump_json()
    item_id = hashlib.sha256(f"{cfg.mode}:{owner}:{body.name}:{encoded}".encode()).hexdigest()[:40]
    with billing_db(write=True) as db:
        if not entitled(account(db, cfg.mode, owner)):
            raise HTTPException(403, "pro_required")
        existing = db.execute("SELECT 1 FROM synq_billing_presets WHERE mode=? AND owner=? AND id=?",
                              (cfg.mode, owner, item_id)).fetchone()
        if not existing:
            count = db.execute("SELECT count(*) FROM synq_billing_presets WHERE mode=? AND owner=?",
                               (cfg.mode, owner)).fetchone()[0]
            if count >= MAX_PRESETS:
                raise HTTPException(409, "saved_search_limit")
            db.execute("INSERT INTO synq_billing_presets VALUES (?,?,?,?,?,?)",
                       (cfg.mode, owner, item_id, body.name, encoded, int(time.time())))
    return {"id": item_id, "name": body.name, "preferences": body.preferences}


@router.post("/presets/delete")
def delete_preset(body: DeletePreset, request: Request, response: Response):
    owner = owner_for(request, response)
    cfg = require_settings()
    with billing_db(write=True) as db:
        db.execute("DELETE FROM synq_billing_presets WHERE mode=? AND owner=? AND id=?", (cfg.mode, owner, body.id))
    return {"ok": True}
