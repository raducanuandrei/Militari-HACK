"""Unmounted foundation for private offer invitations.

The default router can only save/reopen/revoke drafts. No provider, OAuth or
personal mailbox is configured. A transport is injected in tests only. A
claim reveals the invitation terms but does not create access to any existing
conversation, accept terms, authorize payments or publish the recipient.
"""
from __future__ import annotations

import hashlib
import hmac
import math
import re
import secrets
import sqlite3
from time import time
from contextlib import contextmanager
from typing import Annotated, Callable, Literal, Protocol

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

from . import invite_identity, member_connect, offers
from .member_deals import Terms
from .member_directory import Token

PREFIX = member_connect.PREFIX + "/invitations"
TTL = 7 * 86400
INVITE_COOLDOWN = 72 * 60 * 60
CatalogKey = Annotated[str, Field(pattern=r"^[a-z0-9-]{3,100}$")]


class NotDispatched(Exception):
    """Transport guarantees nothing reached a provider. Never use for an uncertain outcome."""


class Sender(Protocol):
    """Server-only dependency. No address, origin or transport chosen by a client."""

    verified: bool
    origin: str

    def deliver(self, *, idempotency_key: str, recipient: str,
                subject: str, message: str, url: str) -> bool: ...


class Viewer(BaseModel):
    model_config = ConfigDict(extra="forbid")
    viewer: Token


class Addressed(Viewer):
    recipient: str = Field(max_length=254)

    @field_validator("recipient")
    @classmethod
    def validate_address(cls, value):
        return invite_identity.normalize_address(value)


class Proposal(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    subject: str = Field(min_length=1, max_length=160, pattern=r"^[^\r\n]+$")
    message: str = Field(min_length=1, max_length=2000)


class CatalogDraft(BaseModel):
    model_config = ConfigDict(extra="forbid")
    requestId: Token
    language: Literal["ro", "en"]
    proposal: Proposal
    expectedRecipient: str = Field(max_length=254)


class CatalogConfirmation(BaseModel):
    model_config = ConfigDict(extra="forbid")
    confirm: StrictBool


class Draft(Addressed):
    requestId: Token
    language: Literal["ro", "en"]
    terms: Terms | Proposal


class Confirmation(Addressed):
    confirm: StrictBool


class Claim(BaseModel):
    model_config = ConfigDict(extra="forbid")
    viewer: Token | None = None
    token: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    confirm: StrictBool


def _recipient_keys(address: str) -> tuple[str, str]:
    # Separate from both the app identity and public directory. Never save the address.
    try:
        return invite_identity.address_digest(address), invite_identity.cooldown_digest(address)
    except ValueError:
        raise HTTPException(503, "Invitations unavailable.") from None


def _viewer(request, response, body=None):
    account, _ = member_connect._context(request, response)
    if body is not None and body.viewer is not None and body.viewer != account:
        raise HTTPException(409, "Check the current account.")
    return account


@contextmanager
def _store(*, write: bool = True):
    if not write:
        db = None
        try:
            db = offers._connection(readonly=True)
            if db is None or not db.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='synq_private_invites'"
            ).fetchone():
                raise _unavailable()
            yield db
        except (OSError, sqlite3.Error) as error:
            raise HTTPException(503, "Invitation storage unavailable.") from error
        finally:
            if db is not None:
                db.close()
        return
    with offers._db() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS synq_private_invites (
            id TEXT PRIMARY KEY, owner TEXT NOT NULL, nonce TEXT NOT NULL,
            recipient_digest TEXT NOT NULL, language TEXT NOT NULL, terms TEXT NOT NULL,
            created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL,
            claim_digest TEXT UNIQUE, claimant TEXT, reserved INTEGER,
            cooldown_digest TEXT, UNIQUE(owner, nonce))""")
        if "cooldown_digest" not in {column["name"] for column in db.execute("PRAGMA table_info(synq_private_invites)")}:
            db.execute("ALTER TABLE synq_private_invites ADD COLUMN cooldown_digest TEXT")
        db.execute("CREATE INDEX IF NOT EXISTS synq_private_by_owner ON synq_private_invites(owner, created)")
        db.execute("CREATE INDEX IF NOT EXISTS synq_private_by_recipient ON synq_private_invites(recipient_digest, reserved)")
        db.execute("""CREATE INDEX IF NOT EXISTS synq_private_by_sender_time
                      ON synq_private_invites(owner, reserved)""")
        yield db


def _copy(lang):
    if lang == "ro":
        return {"subject": "Ai primit o propunere în SYNQ",
                "message": "Conectează-te în SYNQ cu adresa la care ai primit invitația pentru a vedea propunerea. Acest pas nu înseamnă acceptarea ofertei."}
    return {"subject": "You have a proposal in SYNQ",
            "message": "Sign in to SYNQ with the email that received this invitation to view the proposal. Opening it does not mean you accept the offer."}


def _unavailable():
    return HTTPException(404, "Invitation unavailable.")


def _owned(db, account, invitation_id):
    row = db.execute("SELECT * FROM synq_private_invites WHERE id=? AND owner=?",
                     (invitation_id, account)).fetchone()
    if not row:
        raise _unavailable()
    return row


def _status(row):
    if row["status"] not in ("revoked", "claimed") and row["expires"] <= time():
        return "expired"
    if row["status"] == "reserved" and row["reserved"] + 300 < time():
        return "unknown"  # Interrupted after reservation: never resend silently.
    return row["status"]


def _retry_at(db, row, now, cooldown_digest=None):
    # The durable reservation survives other request IDs, campaign edits, claim
    # and revocation. Check inside the same BEGIN IMMEDIATE that reserves a send.
    # Legacy data has only the exact recipient HMAC. Reads never migrate it;
    # all new reservations also carry a separate case-insensitive rate key.
    params = (row["owner"], now - INVITE_COOLDOWN, row["recipient_digest"])
    if "cooldown_digest" in row.keys():
        previous = db.execute("""SELECT MAX(reserved) FROM synq_private_invites
            WHERE owner=? AND reserved>? AND (recipient_digest=? OR cooldown_digest=?)""",
            (*params, cooldown_digest or row["cooldown_digest"])).fetchone()[0]
    else:
        previous = db.execute("""SELECT MAX(reserved) FROM synq_private_invites
            WHERE owner=? AND reserved>? AND recipient_digest=?""", params).fetchone()[0]
    return previous + INVITE_COOLDOWN if previous is not None else None


def _owner_view(db, row, enabled):
    status = _status(row)
    retry_at = _retry_at(db, row, time()) if enabled and status == "draft" else None
    return {"id": row["id"], "status": status, "canSend": enabled and status == "draft" and retry_at is None,
            **({"retryAt": offers._date(retry_at)} if retry_at is not None else {}),
            "expiresAt": offers._date(row["expires"]), "language": row["language"],
            "preview": _copy(row["language"]), "terms": _content(row["terms"])}


def _content(raw):
    import json
    value = json.loads(raw)
    return Proposal.model_validate(value) if "subject" in value else Terms.model_validate(value)


def build_router(*, sender: Sender | None = None,
                 catalog_recipient: Callable[[Request, str], str | None] | None = None):
    api = APIRouter(prefix=PREFIX, route_class=offers.PrivateOfferRoute)

    def enabled():
        # A deployment environment variable by itself cannot enable any delivery.
        return (invite_identity.enabled() and sender is not None and sender.verified is True
                and re.fullmatch(r"https://[A-Za-z0-9.-]+", sender.origin) is not None)

    def draft(body: Draft, request: Request, response: Response):
        owner = _viewer(request, response, body)
        digest, cooldown = _recipient_keys(body.recipient)
        terms = body.terms.model_dump_json()
        with _store() as db:
            prior = db.execute("SELECT * FROM synq_private_invites WHERE owner=? AND nonce=?",
                               (owner, body.requestId)).fetchone()
            if prior:
                if (prior["recipient_digest"], prior["language"], prior["terms"]) != (digest, body.language, terms):
                    raise HTTPException(409, "Changed draft. Use a new request ID.")
                return _owner_view(db, prior, enabled())
            now = int(time())
            if db.execute("SELECT COUNT(*) FROM synq_private_invites WHERE owner=? AND created>?",
                          (owner, now - 86400)).fetchone()[0] >= 50:
                raise HTTPException(429, "Draft limit reached.")
            key = secrets.token_urlsafe(24)
            db.execute("""INSERT INTO synq_private_invites
                (id, owner, nonce, recipient_digest, cooldown_digest, language, terms, created, expires, status)
                VALUES (?,?,?,?,?,?,?,?,?,'draft')""",
                       (key, owner, body.requestId, digest, cooldown, body.language, terms, now, now + TTL))
            return _owner_view(db, _owned(db, owner, key), enabled())

    @api.post("/claim")
    def claim(body: Claim, request: Request, response: Response):
        viewer = _viewer(request, response, body)
        target = invite_identity.signed_recipient(request.session)
        if not body.confirm or not target:
            raise _unavailable()
        digest = hashlib.sha256(body.token.encode()).hexdigest()
        with _store() as db:
            row = db.execute("SELECT * FROM synq_private_invites WHERE claim_digest=?", (digest,)).fetchone()
            if (not row or row["owner"] == viewer or _status(row) not in ("sent", "unknown")
                    or not hmac.compare_digest(row["recipient_digest"], target)):
                raise _unavailable()
            updated = db.execute("""UPDATE synq_private_invites SET status='claimed', claimant=?, claim_digest=NULL
                WHERE id=? AND claim_digest=? AND claimant IS NULL AND expires>?""",
                                 (viewer, row["id"], digest, int(time())))
            if updated.rowcount != 1:
                raise _unavailable()
            return {"id": row["id"], "status": "claimed", "terms": _content(row["terms"])}

    @api.get("/{invitation_id}")
    def detail(invitation_id: Token, request: Request, response: Response):
        viewer = _viewer(request, response)
        with _store(write=False) as db:
            row = db.execute("SELECT * FROM synq_private_invites WHERE id=? AND (owner=? OR claimant=?)",
                             (invitation_id, viewer, viewer)).fetchone()
            if not row:
                raise _unavailable()
            if row["owner"] == viewer:
                return _owner_view(db, row, enabled())
            return {"id": row["id"], "status": "claimed", "terms": _content(row["terms"])}

    @api.post("/{invitation_id}/revoke")
    def revoke(invitation_id: Token, body: Viewer, request: Request, response: Response):
        owner = _viewer(request, response, body)
        with _store() as db:
            row = _owned(db, owner, invitation_id)
            if _status(row) in ("claimed", "reserved"):
                raise HTTPException(409, "Cannot revoke this invitation.")
            db.execute("UPDATE synq_private_invites SET status='revoked', claim_digest=NULL WHERE id=?",
                       (invitation_id,))
            return _owner_view(db, _owned(db, owner, invitation_id), enabled())

    def confirm(invitation_id: Token, body: Confirmation, request: Request, response: Response):
        owner = _viewer(request, response, body)
        if not body.confirm:
            raise HTTPException(409, "Review the invitation before sending.")
        if not enabled():
            raise HTTPException(503, "Delivery disabled. No email was sent.")
        target, cooldown = _recipient_keys(body.recipient)
        with _store() as db:
            row = _owned(db, owner, invitation_id)
            if not hmac.compare_digest(row["recipient_digest"], target):
                raise HTTPException(409, "Review the recipient again.")
            if _status(row) != "draft":
                return _owner_view(db, row, enabled())
            now = time()
            retry_at = _retry_at(db, row, now, cooldown)
            if retry_at is not None:
                raise HTTPException(429, {"code": "invitation_cooldown", "retryAt": offers._date(retry_at)},
                                    headers={"Retry-After": str(math.ceil(retry_at - now))})
            if (db.execute("SELECT COUNT(*) FROM synq_private_invites WHERE owner=? AND reserved>?",
                           (owner, now - 86400)).fetchone()[0] >= 12 or
                    db.execute("SELECT 1 FROM synq_private_invites WHERE recipient_digest=? AND reserved>?",
                               (target, now - 3600)).fetchone()):
                raise HTTPException(429, "Invitation limit reached.")
            token = secrets.token_urlsafe(32)
            digest = hashlib.sha256(token.encode()).hexdigest()
            result = db.execute("""UPDATE synq_private_invites SET status='reserved', reserved=?, claim_digest=?, cooldown_digest=?
                WHERE id=? AND status='draft' AND expires>?""", (now, digest, cooldown, invitation_id, now))
            if result.rowcount != 1:
                raise HTTPException(409, "Review the invitation again.")
            copy = _copy(row["language"])
        # The reservation above must commit before calling the sender. No offer,
        # internal budget or user-provided text is included in the notification.
        try:
            accepted = sender.deliver(idempotency_key=invitation_id, recipient=body.recipient,
                                      url=sender.origin + "/#invite/" + token, **copy)
            status = "sent" if accepted is True else "unknown"
        except NotDispatched:
            status = "not_sent"
        except Exception:
            status = "unknown"
        with _store() as db:
            if status == "not_sent":
                # Keep the invitation terminal/idempotent; another send requires
                # a separate draft and a fresh explicit confirmation.
                db.execute("""UPDATE synq_private_invites
                    SET status='not_sent', reserved=NULL, claim_digest=NULL
                    WHERE id=? AND status='reserved'""", (invitation_id,))
            else:
                # A slow provider must not shorten the 72h window.
                db.execute("""UPDATE synq_private_invites SET status=?, reserved=MAX(reserved,?)
                    WHERE id=? AND status='reserved'""", (status, time(), invitation_id))
            return _owner_view(db, _owned(db, owner, invitation_id), enabled())

    if catalog_recipient is None:
        api.post("/draft")(draft)
        api.post("/{invitation_id}/confirm")(confirm)
    else:
        def resolve(request, key):
            address = catalog_recipient(request, key)
            if not enabled() or not address:
                raise _unavailable()
            return address

        @api.get("/catalog/{key}/status")
        def catalog_status(key: CatalogKey, request: Request, response: Response):
            _viewer(request, response)
            address = catalog_recipient(request, key) if enabled() else None
            return {"available": bool(address), "recipient": address}

        @api.post("/catalog/{key}/draft")
        def catalog_draft(key: CatalogKey, body: CatalogDraft, request: Request, response: Response):
            owner = _viewer(request, response)
            address = resolve(request, key)
            if address != body.expectedRecipient:
                raise HTTPException(409, "Review the recipient again.")
            return draft(Draft(viewer=owner, recipient=address, requestId=body.requestId,
                               language=body.language, terms=body.proposal), request, response)

        @api.post("/catalog/{key}/{invitation_id}/confirm")
        def catalog_confirm(key: CatalogKey, invitation_id: Token, body: CatalogConfirmation, request: Request, response: Response):
            owner = _viewer(request, response)
            return confirm(invitation_id, Confirmation(viewer=owner, recipient=resolve(request, key),
                           confirm=body.confirm), request, response)

    return api


router = build_router()
