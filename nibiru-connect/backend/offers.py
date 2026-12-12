"""Private, expiring partner offers. Public terms and response only; no mailing."""
import hashlib
import json
import math
import os
import re
import secrets
import sqlite3

from . import durable_db
import time
from contextlib import contextmanager
from datetime import datetime, timezone
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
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
InboxStatus = Literal["pending", "expired", "interested", "declined", "counter"]
INBOX_DEFAULT_LIMIT = 20
INBOX_MAX_LIMIT = 50
MAX_VERSIONS = 20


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


class Revision(BaseModel):
    # The caller cannot switch the partner, title or payer in a negotiation.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    ownerToken: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    activation: str = Field(min_length=1, max_length=1000)
    deliverables: str = Field(min_length=1, max_length=1000)
    cashAmount: Currency | None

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
    # Respect an explicitly configured Radu runtime DB as a one-file fallback.
    # An explicit unified path wins; never merge files implicitly.
    setting = os.getenv("NIBIRU_OFFERS_DB") or os.getenv("CONNECT_DB")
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


def _connection(*, readonly=False):
    remote = durable_db.remote_config()
    if remote:
        return durable_db.connect_remote(remote)
    path = _db_path()
    if readonly:
        try:
            uri = path.resolve(strict=True).as_uri()
        except FileNotFoundError:
            return None
        db = sqlite3.connect(uri + "?mode=ro", uri=True, timeout=5.0)
    else:
        path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
        if not path.exists():
            # Prevent permissive umask from making an initially empty DB readable by other users.
            fd = os.open(path, os.O_CREAT | os.O_WRONLY, 0o600)
            os.close(fd)
        db = sqlite3.connect(path, timeout=5.0)
    db.row_factory = sqlite3.Row
    return db


@contextmanager
def _db():
    db = None
    try:
        db = _connection()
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


def _date(epoch: int | float) -> str:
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


class InboxItem(BaseModel):
    id: str
    title: str
    partnerName: str
    status: InboxStatus
    createdAt: str
    expiresAt: str
    repliedAt: str | None


class InboxResult(BaseModel):
    offers: list[InboxItem]


def _has_revisions(db: sqlite3.Connection) -> bool:
    return db.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'offer_revisions'"
    ).fetchone() is not None


def _inbox_rows(scope: str, limit: int) -> list[sqlite3.Row]:
    # The read-only inbox does not initialize, migrate, or write offer storage.
    db = None
    try:
        db = _connection(readonly=True)
        if db is None:
            return []
        if db.execute("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'partner_offers'").fetchone() is None:
            return []
        # Show a single row per negotiation. The historical tokens still open
        # their immutable versions; the newest owner link gives the timeline.
        has_versions = _has_revisions(db)
        latest = """ AND NOT EXISTS (
            SELECT 1 FROM offer_revisions r
            JOIN partner_offers child ON child.owner_digest = r.child_digest
            WHERE r.parent_digest = partner_offers.owner_digest
              AND child.owner_scope COLLATE BINARY = partner_offers.owner_scope
        )""" if has_versions else ""
        # Keep the same display-only identifier through a revision so returning
        # from a Google OAuth popup cannot discard an unsent invitation.
        root_digest = """COALESCE((
            SELECT r.root_digest FROM offer_revisions r
            WHERE r.child_digest = partner_offers.owner_digest
        ), partner_offers.owner_digest)""" if has_versions else "owner_digest"
        return db.execute(
            "SELECT " + root_digest + """ AS owner_digest, created_at, expires_at, replied_at,
               CASE WHEN json_valid(recipient_terms) THEN json_extract(recipient_terms, '$.title') END AS title,
               CASE WHEN json_valid(recipient_terms) THEN json_extract(recipient_terms, '$.partnerName') END AS partner_name,
               CASE WHEN json_valid(reply) THEN json_extract(reply, '$.action') END AS action,
               reply IS NOT NULL AS has_reply
               FROM partner_offers
               WHERE owner_scope COLLATE BINARY = ?""" + latest + """
               ORDER BY created_at DESC, owner_digest ASC LIMIT ?""",
            (scope, limit),
        ).fetchall()
    except (OSError, sqlite3.Error) as error:
        raise HTTPException(503, "Stocarea ofertelor nu este disponibilă momentan.") from error
    finally:
        if db is not None:
            db.close()


def _display_id(owner_digest: str) -> str:
    # Not a capability: never resolves through either owner or recipient token route.
    return "offer-" + hashlib.sha256(("nibiru:offer-inbox:v1:" + owner_digest).encode("ascii")).hexdigest()[:32]


def _inbox_item(row: sqlite3.Row, now: int) -> InboxItem | None:
    title, partner_name = row["title"], row["partner_name"]
    if not isinstance(title, str) or not 1 <= len(title) <= 120 or not isinstance(partner_name, str) or not 1 <= len(partner_name) <= 120:
        return None
    created_at, expires_at, replied_at = row["created_at"], row["expires_at"], row["replied_at"]
    if type(created_at) is not int or type(expires_at) is not int:
        return None
    status: InboxStatus
    if row["has_reply"]:
        status = row["action"]
        if status not in {"interested", "declined", "counter"} or type(replied_at) is not int:
            return None
    else:
        status = "expired" if expires_at <= now else "pending"
        replied_at = None
    try:
        ident = _display_id(row["owner_digest"])
        return InboxItem(
            id=ident, title=title, partnerName=partner_name, status=status,
            createdAt=_date(created_at), expiresAt=_date(expires_at),
            repliedAt=_date(replied_at) if replied_at is not None else None,
        )
    except (OverflowError, OSError, TypeError, ValueError):
        return None


@router.get("/inbox", response_model=InboxResult)
def offer_inbox(
    request: Request,
    response: Response,
    limit: Annotated[int, Query(ge=1, le=INBOX_MAX_LIMIT)] = INBOX_DEFAULT_LIMIT,
) -> InboxResult:
    if os.getenv("AUTH_DISABLED", "false").lower() == "true":
        raise HTTPException(403, "Lista ofertelor nu este disponibilă în demo.")
    scope = _owner_scope(request)
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site" or (origin is not None and origin != str(request.base_url).rstrip("/")):
        raise HTTPException(403, "Cerere din altă origine.")
    response.headers["Vary"] = "Cookie"
    now = int(time.time())
    items = (_inbox_item(row, now) for row in _inbox_rows(scope, limit))
    return InboxResult(offers=[item for item in items if item is not None])


def _insert_offer(db: sqlite3.Connection, terms: OfferDraft, scope: str):
    owner_token, recipient_token = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    created = int(time.time())
    expires = created + TTL_SECONDS
    db.execute(
        """INSERT INTO partner_offers
           (recipient_digest, owner_digest, owner_scope, created_at, expires_at, recipient_terms)
           VALUES (?, ?, ?, ?, ?, ?)""",
        (_digest(recipient_token), _digest(owner_token), scope, created, expires,
         terms.model_dump_json(exclude={"cashPayer"} if terms.cashPayer is None else set())),
    )
    return {"recipientToken": recipient_token, "ownerToken": owner_token, "expiresAt": _date(expires)}


@router.post("", status_code=201)
def create_offer(terms: OfferDraft, request: Request):
    scope = _owner_scope(request)
    with _db() as db:
        return _insert_offer(db, terms, scope)


def _owned(db: sqlite3.Connection, token: str, scope: str) -> sqlite3.Row:
    row = db.execute(
        "SELECT * FROM partner_offers WHERE owner_digest = ? AND owner_scope COLLATE BINARY = ?",
        (_verified_digest(token), scope),
    ).fetchone()
    if row is None:
        raise HTTPException(404, "Oferta nu este disponibilă.")
    return row


def _negotiation(db: sqlite3.Connection, row: sqlite3.Row) -> dict:
    """Only for the verified owner WITH the matching private management token.
    Previous versions expose timestamps and status, not older terms, notes or tokens.
    """
    prior, revised = [], False
    child = row["owner_digest"]
    if _has_revisions(db):
        revised = db.execute("SELECT 1 FROM offer_revisions WHERE parent_digest = ?",
                             (row["owner_digest"],)).fetchone() is not None
        for _ in range(MAX_VERSIONS):
            parent = db.execute(
                """SELECT p.owner_digest, p.created_at, p.replied_at
                   FROM offer_revisions r JOIN partner_offers p ON p.owner_digest = r.parent_digest
                   WHERE r.child_digest = ? AND p.owner_scope COLLATE BINARY = ?""",
                (child, row["owner_scope"]),
            ).fetchone()
            if parent is None:
                break
            # Revisions are created only after an actual counterproposal.
            prior.append({"createdAt": _date(parent["created_at"]), "repliedAt": _date(parent["replied_at"])})
            child = parent["owner_digest"]
    return {"id": _display_id(child), "priorVersions": prior[::-1], "revised": revised,
            "canRevise": not revised and len(prior) + 1 < MAX_VERSIONS and row["reply"] is not None
                         and json.loads(row["reply"]).get("action") == "counter"}


@router.get("/owner/{token}")
def owner_offer(token: str, request: Request):
    scope = _owner_scope(request)
    with _db() as db:
        row = _owned(db, token, scope)
        result = _projection(row)
        if os.getenv("AUTH_DISABLED", "false").lower() != "true":
            result["negotiation"] = _negotiation(db, row)
        return result


@router.post("/revisions", status_code=201)
def revise_offer(body: Revision, request: Request):
    if os.getenv("AUTH_DISABLED", "false").lower() == "true":
        raise HTTPException(403, "Versiunile private nu sunt disponibile în demo.")
    scope = _owner_scope(request)
    with _db() as db:
        # Exactly one child per counterproposal, even on double taps / two tabs.
        db.execute("BEGIN IMMEDIATE")
        row = _owned(db, body.ownerToken, scope)
        if not _negotiation(db, row)["canRevise"]:
            raise HTTPException(409, "Versiune indisponibilă. Verifică ultima contraofertă.")
        previous = OfferDraft.model_validate_json(row["recipient_terms"])
        revised = OfferDraft.model_validate({
            **previous.model_dump(), **body.model_dump(exclude={"ownerToken"}),
        })
        if previous == revised:
            raise HTTPException(422, "Modifică suma sau condițiile înainte de a continua.")
        db.execute("""CREATE TABLE IF NOT EXISTS offer_revisions (
          parent_digest TEXT PRIMARY KEY NOT NULL, child_digest TEXT UNIQUE NOT NULL,
          root_digest TEXT NOT NULL
        )""")
        created = _insert_offer(db, revised, scope)
        parent = row["owner_digest"]
        db.execute("""INSERT INTO offer_revisions (parent_digest, child_digest, root_digest)
                   VALUES (?, ?, COALESCE((SELECT root_digest FROM offer_revisions WHERE child_digest = ?), ?))""",
                   (parent, _digest(created["ownerToken"]), parent, parent))
        return created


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
