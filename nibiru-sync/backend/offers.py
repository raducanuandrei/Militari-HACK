"""Private, expiring partner offers. Public terms and response only; no mailing."""
import hashlib
import hmac
import json
import math
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, StrictFloat, StrictInt, field_validator, model_validator

OFFER_PREFIX = "/api/v1/partners/offers"
PUBLIC_REPLY = re.compile(rf"{OFFER_PREFIX}/reply/[A-Za-z0-9_-]{{43}}\Z")
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}\Z")
TTL_SECONDS = 14 * 24 * 60 * 60
MAX_CASH = 10_000_000
MAX_BODY_BYTES = 16_384
Currency = StrictInt | StrictFloat
ReplyAction = Literal["interested", "declined", "counter"]


def can_open_public_reply(method: str, path: str) -> bool:
    return method in {"GET", "POST"} and PUBLIC_REPLY.fullmatch(path) is not None


def _private_headers(response):
    response.headers["Cache-Control"] = "no-store, private"
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Robots-Tag"] = "noindex, nofollow"
    return response


class PrivateOfferRoute(APIRoute):
    def get_route_handler(self):
        default_handler = super().get_route_handler()

        async def handler(request: Request):
            try:
                if request.method == "POST":
                    _check_write(request)
                    request = await _bounded_json_request(request)
                response = await default_handler(request)
            except RequestValidationError as error:
                raise HTTPException(422, "Verifică datele și sumele introduse.", headers={
                    "Cache-Control": "no-store, private",
                    "Referrer-Policy": "no-referrer",
                    "X-Robots-Tag": "noindex, nofollow",
                }) from error
            except HTTPException as error:
                # The API never emits submitted terms or validates capability differences.
                error.headers = {
                    **(error.headers or {}),
                    "Cache-Control": "no-store, private",
                    "Referrer-Policy": "no-referrer",
                    "X-Robots-Tag": "noindex, nofollow",
                }
                raise
            return _private_headers(response)
        return handler


router = APIRouter(prefix=OFFER_PREFIX, route_class=PrivateOfferRoute)


def _check_write(request: Request):
    if request.headers.get("sec-fetch-site") == "cross-site":
        raise HTTPException(403, "Cerere din altă origine.")
    origin = request.headers.get("origin")
    if origin is not None and origin != str(request.base_url).rstrip("/"):
        raise HTTPException(403, "Cerere din altă origine.")
    content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if content_type != "application/json":
        raise HTTPException(415, "Format JSON necesar.")


async def _bounded_json_request(request: Request) -> Request:
    data = bytearray()
    async for chunk in request.stream():
        if len(data) + len(chunk) > MAX_BODY_BYTES:
            raise HTTPException(413, "Cererea este prea mare.")
        data.extend(chunk)

    async def read_body():
        return {"type": "http.request", "body": bytes(data), "more_body": False}

    return Request(request.scope, receive=read_body)


def _cash(value: Currency | None) -> Currency | None:
    if value is None:
        return None
    if not 0 <= value <= MAX_CASH or not math.isfinite(value):
        raise ValueError("Suma este în afara intervalului acceptat.")
    amount = Decimal(str(value))
    if amount != amount.quantize(Decimal("0.01")):
        raise ValueError("Folosește cel mult două zecimale.")
    return value


class OfferDraft(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    partnerName: str = Field(min_length=1, max_length=120)
    cashAmount: Currency | None
    cashPayer: Literal["organizer", "partner"] | None = None
    activation: str = Field(min_length=1, max_length=1000)
    deliverables: str = Field(min_length=1, max_length=1000)

    @field_validator("cashAmount")
    @classmethod
    def validate_cash(cls, value):
        return _cash(value)


class Reply(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    action: ReplyAction
    counterAmount: Currency | None = None
    note: str = Field(default="", max_length=600)

    @field_validator("counterAmount")
    @classmethod
    def validate_cash(cls, value):
        return _cash(value)

    @model_validator(mode="after")
    def check_counter(self):
        if self.action != "counter" and self.counterAmount is not None:
            raise ValueError("Suma este permisă doar pentru contraofertă.")
        if self.action == "counter" and self.counterAmount is None and not self.note:
            raise ValueError("Scrie o condiție sau propune o sumă.")
        return self


def _owner_scope(request: Request) -> str:
    subject = request.scope.get("session", {}).get("sub")
    if isinstance(subject, str) and subject.strip():
        return "user:" + subject
    if os.getenv("AUTH_DISABLED", "false").lower() == "true":
        return "demo"
    raise HTTPException(401, "Autentificare necesară. Reconectează-te pentru a gestiona oferta.")


def _db_path() -> Path:
    setting = os.getenv("NIBIRU_OFFERS_DB")
    state_home = os.getenv("XDG_STATE_HOME")
    default_root = Path(state_home).expanduser() if state_home else Path.home() / ".local" / "state"
    return Path(setting).expanduser() if setting else default_root / "nibiru-sync" / "offers.sqlite3"


_CREATE = """
CREATE TABLE IF NOT EXISTS partner_offers (
    recipient_digest TEXT PRIMARY KEY NOT NULL,
    owner_digest TEXT UNIQUE NOT NULL,
    owner_scope TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    recipient_terms TEXT NOT NULL,
    reply TEXT,
    replied_at INTEGER
)
"""


@contextmanager
def _db():
    path = _db_path()
    db = None
    try:
        path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
        if not path.exists():
            # Prevent permissive umask from making an initially empty DB readable by other users.
            fd = os.open(path, os.O_CREAT | os.O_WRONLY, 0o600)
            os.close(fd)
        db = sqlite3.connect(path, timeout=5.0)
        db.row_factory = sqlite3.Row
        db.execute(_CREATE)
        yield db
        db.commit()
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Stocarea ofertelor nu este disponibilă momentan.") from error
    finally:
        if db is not None:
            db.close()


def _digest(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def _verified_digest(token: str) -> str:
    if not TOKEN.fullmatch(token):
        raise HTTPException(404, "Oferta nu este disponibilă.")
    return _digest(token)


def _date(epoch: int) -> str:
    return datetime.fromtimestamp(epoch, timezone.utc).isoformat()


def _projection(row: sqlite3.Row) -> dict:
    response = json.loads(row["reply"]) if row["reply"] is not None else None
    if response is not None:
        response["createdAt"] = _date(row["replied_at"])
    expired = row["expires_at"] <= int(time.time())
    return {
        "offer": json.loads(row["recipient_terms"]),
        "createdAt": _date(row["created_at"]),
        "expiresAt": _date(row["expires_at"]),
        "status": response["action"] if response else "expired" if expired else "pending",
        "response": response,
    }


@router.post("", status_code=201)
def create_offer(terms: OfferDraft, request: Request):
    scope = _owner_scope(request)
    owner_token, recipient_token = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    created = int(time.time())
    expires = created + TTL_SECONDS
    with _db() as db:
        db.execute(
            """INSERT INTO partner_offers
               (recipient_digest, owner_digest, owner_scope, created_at, expires_at, recipient_terms)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (_digest(recipient_token), _digest(owner_token), scope, created, expires, terms.model_dump_json(exclude={"cashPayer"} if terms.cashPayer is None else set())),
        )
    return {"recipientToken": recipient_token, "ownerToken": owner_token, "expiresAt": _date(expires)}


@router.get("/owner/{token}")
def owner_offer(token: str, request: Request):
    scope = _owner_scope(request)
    with _db() as db:
        row = db.execute("SELECT * FROM partner_offers WHERE owner_digest = ?", (_verified_digest(token),)).fetchone()
        if row is None or not hmac.compare_digest(row["owner_scope"].encode(), scope.encode()):
            raise HTTPException(404, "Oferta nu este disponibilă.")
        return _projection(row)


def _public_offer(db, digest: str):
    row = db.execute("SELECT * FROM partner_offers WHERE recipient_digest = ?", (digest,)).fetchone()
    if row is None:
        raise HTTPException(404, "Oferta nu este disponibilă.")
    if row["expires_at"] <= int(time.time()):
        raise HTTPException(410, "Linkul a expirat.")
    return row


@router.get("/reply/{token}")
def recipient_offer(token: str):
    with _db() as db:
        return _projection(_public_offer(db, _verified_digest(token)))


@router.post("/reply/{token}")
def recipient_reply(token: str, reply: Reply):
    digest = _verified_digest(token)
    payload = reply.model_dump()
    with _db() as db:
        # A conflicting reply cannot race past the one-response guard.
        db.execute("BEGIN IMMEDIATE")
        row = _public_offer(db, digest)
        if row["reply"] is not None:
            if json.loads(row["reply"]) != payload:
                raise HTTPException(409, "Oferta are deja un răspuns înregistrat.")
            return _projection(row)
        db.execute(
            "UPDATE partner_offers SET reply = ?, replied_at = ? WHERE recipient_digest = ?",
            (reply.model_dump_json(), int(time.time()), digest),
        )
        return _projection(_public_offer(db, digest))
