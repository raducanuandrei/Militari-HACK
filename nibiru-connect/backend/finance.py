"""Private, append-only EUR records for a Connect negotiation. Never moves money."""
import os
import sqlite3
from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictInt, field_validator

from . import offers

FINANCE_PREFIX = "/api/v1/partners/finance"
router = APIRouter(prefix=FINANCE_PREFIX, route_class=offers.PrivateOfferRoute)
MAX_CENTS = offers.MAX_CASH * 100
Cents = Annotated[StrictInt, Field(ge=0, le=MAX_CENTS)]
try:
    BUSINESS_ZONE = ZoneInfo("Europe/Bucharest")
except ZoneInfoNotFoundError:  # Windows installations without an IANA timezone database.
    BUSINESS_ZONE = timezone.utc


class OwnerRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    ownerToken: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")


class Breakdown(OwnerRequest):
    baseCents: Cents | None
    rightsCents: Cents | None
    exclusivityCents: Cents | None
    otherCents: Cents | None


class ManualEntry(OwnerRequest):
    reference: str = Field(min_length=1, max_length=120)
    amountCents: Cents
    currency: Literal["EUR"]

    @field_validator("reference")
    @classmethod
    def printable_reference(cls, value: str):
        if not value.isprintable():
            raise ValueError("Invalid reference")
        return value

    @field_validator("paidOn", "confirmedOn", check_fields=False)
    @classmethod
    def calendar_date(cls, value: str):
        day = date.fromisoformat(value)
        if day.isoformat() != value or day > datetime.now(BUSINESS_ZONE).date():
            raise ValueError("Invalid date")
        return value


class Agreement(ManualEntry):
    confirmedOn: str
    confirmedExternally: StrictBool

    @field_validator("confirmedExternally")
    @classmethod
    def require_separate_agreement(cls, value: bool):
        if not value:
            raise ValueError("A separate, confirmed agreement is required")
        return value


class Payment(ManualEntry):
    paidOn: str
    amountCents: Cents = Field(gt=0)


# Only the authenticated owner's private ledger goes here, never recipient_terms.
# The same SQLite transaction serializes writes against Connect revisions.
def _schema(db: sqlite3.Connection):
    db.execute("""CREATE TABLE IF NOT EXISTS finance_breakdowns (
        owner_scope TEXT NOT NULL, opportunity_id TEXT NOT NULL, revision INTEGER NOT NULL,
        base_cents INTEGER, rights_cents INTEGER, exclusivity_cents INTEGER, other_cents INTEGER,
        total_cents INTEGER, currency TEXT NOT NULL CHECK (currency = 'EUR'),
        PRIMARY KEY (owner_scope, opportunity_id, revision)
    )""")
    db.execute("""CREATE TABLE IF NOT EXISTS finance_entries (
        owner_scope TEXT NOT NULL, opportunity_id TEXT NOT NULL, revision INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('agreement', 'payment')),
        reference TEXT NOT NULL, amount_cents INTEGER NOT NULL CHECK (amount_cents >= 0),
        currency TEXT NOT NULL CHECK (currency = 'EUR'),
        effective_on TEXT NOT NULL, recorded_at TEXT NOT NULL,
        PRIMARY KEY (owner_scope, opportunity_id, kind, reference)
    )""")
    db.execute("""CREATE UNIQUE INDEX IF NOT EXISTS finance_one_agreement
        ON finance_entries (owner_scope, opportunity_id) WHERE kind = 'agreement'""")


def _breakdown(db: sqlite3.Connection, key: tuple[str, str], revision: int,
               proposed: int | None, body: OwnerRequest):
    row = db.execute("""SELECT base_cents AS baseCents, rights_cents AS rightsCents,
            exclusivity_cents AS exclusivityCents, other_cents AS otherCents
        FROM finance_breakdowns WHERE owner_scope = ? AND opportunity_id = ? AND revision = ?""",
        (*key, revision)).fetchone()
    previous = dict(row) if row else None
    if not isinstance(body, Breakdown):
        return previous

    amounts = (body.baseCents, body.rightsCents, body.exclusivityCents, body.otherCents)
    subtotal = sum(value for value in amounts if value is not None)
    # This is a reconciliation check against the immutable offer, not a pricing engine.
    total = None if None in amounts else subtotal
    if subtotal > MAX_CENTS or total != proposed:
        raise HTTPException(422, "Defalcarea nu corespunde ofertei.")
    values = body.model_dump(exclude={"ownerToken"})
    if previous is None:
        db.execute("""INSERT INTO finance_breakdowns (
            owner_scope, opportunity_id, revision, base_cents, rights_cents,
            exclusivity_cents, other_cents, total_cents, currency
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'EUR')""", (*key, revision, *amounts, total))
    elif previous != values:
        raise HTTPException(409, "Versiunea are deja o defalcare.")
    return values


def _record(db: sqlite3.Connection, key: tuple[str, str], revision: int, entry: Agreement | Payment):
    agreement = isinstance(entry, Agreement)
    kind = "agreement" if agreement else "payment"
    effective_on = entry.confirmedOn if agreement else entry.paidOn
    # Retrying after a network failure must not book a second payment. The
    # original revision remains attached even after a later offer supersedes it.
    existing = db.execute("""SELECT reference, amount_cents, effective_on FROM finance_entries
        WHERE owner_scope = ? AND opportunity_id = ? AND kind = ?
        AND (kind = 'agreement' OR reference = ?)""", (*key, kind, entry.reference)).fetchone()
    if existing is not None:
        if tuple(existing) != (entry.reference, entry.amountCents, effective_on):
            raise HTTPException(409, "Există deja o înregistrare cu alte date.")
        return
    db.execute("""INSERT INTO finance_entries (
        owner_scope, opportunity_id, revision, kind, reference, amount_cents,
        currency, effective_on, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (*key, revision, kind, entry.reference, entry.amountCents, entry.currency,
         effective_on, datetime.now(timezone.utc).isoformat()))


def _entries(db: sqlite3.Connection, key: tuple[str, str]):
    agreement, payments = None, []
    rows = db.execute("""SELECT revision, kind, reference, amount_cents, currency,
            effective_on, recorded_at FROM finance_entries
        WHERE owner_scope = ? AND opportunity_id = ? ORDER BY recorded_at, rowid""", key)
    for row in rows:
        # Don't sum anything outside Connect's single supported currency.
        if row["currency"] != "EUR":
            raise HTTPException(409, "Monede incompatibile.")
        entry = {
            "revision": row["revision"], "reference": row["reference"],
            "amountCents": row["amount_cents"], "currency": row["currency"],
            "recordedAt": row["recorded_at"], "source": "manual",
        }
        if row["kind"] == "agreement":
            agreement = {**entry, "confirmedOn": row["effective_on"], "status": "confirmed"}
        else:
            payments.append({**entry, "paidOn": row["effective_on"], "status": "recorded"})
    return agreement, payments


def _ledger(body: OwnerRequest, request: Request, response: Response):
    if os.getenv("AUTH_DISABLED", "false").lower() == "true":
        raise HTTPException(403, "Registrul privat nu este disponibil în demo.")
    # This Connect version has only signed user subjects, no organization
    # membership. Never accept scope, payer, opportunity or revision from a client.
    scope = offers._owner_scope(request)
    response.headers["Vary"] = "Cookie"
    writing = isinstance(body, (Breakdown, Agreement, Payment))
    with offers._db() as db:
        db.execute("BEGIN IMMEDIATE" if writing else "BEGIN")
        row = offers._owned(db, body.ownerToken, scope)
        negotiation = offers._negotiation(db, row)
        if negotiation["revised"]:
            raise HTTPException(409, "Folosește linkul privat al ultimei versiuni.")
        key = (scope, negotiation["id"])
        revision = len(negotiation["priorVersions"]) + 1
        offer = offers.OfferDraft.model_validate_json(row["recipient_terms"])
        # Legacy sponsorships omit cashPayer; Connect defines partner as payer.
        payer = offer.cashPayer or "partner"
        proposed = None if offer.cashAmount is None else int(Decimal(str(offer.cashAmount)) * 100)
        # A first read must not attempt a deferred transaction upgrade while
        # another tab reads. Both tables are created atomically on first write.
        if writing:
            _schema(db)
        if writing or db.execute("""SELECT 1 FROM sqlite_master WHERE type = 'table'
                AND name IN ('finance_entries', 'finance_breakdowns')""").fetchone():
            breakdown = _breakdown(db, key, revision, proposed, body)
            if isinstance(body, (Agreement, Payment)):
                _record(db, key, revision, body)
            agreement, payments = _entries(db, key)
        else:
            breakdown, agreement, payments = None, None, []
        committed = agreement["amountCents"] if agreement else None
        recorded = sum(p["amountCents"] for p in payments) if payments else None
        if recorded is not None and recorded > 2**53 - 1:
            raise HTTPException(422, "Suma depășește limita de precizie.")
        outstanding = None if committed is None or recorded is None else max(0, committed - recorded)
        return {
            "opportunityId": key[1], "revision": revision, "currency": "EUR",
            "payer": payer, "payee": "partner" if payer == "organizer" else "organizer",
            "proposedCents": proposed, "proposalSource": "offer", "proposalStatus": "proposed",
            "breakdown": breakdown,
            "agreement": agreement, "committedCents": committed,
            "committedSource": "manual" if agreement else None,
            "committedStatus": "confirmed" if agreement else None,
            "committedRevision": agreement["revision"] if agreement else None,
            "payments": payments, "recordedCents": recorded,
            "recordedStatus": "recorded" if payments else None,
            "outstandingCents": outstanding,
            "outstandingSource": "calculated" if outstanding is not None else None,
            "outstandingStatus": "estimated" if outstanding is not None else None,
        }


# Even the read uses a bounded JSON POST to keep the capability out of URLs/logs.
@router.post("/summary")
def summary(body: OwnerRequest, request: Request, response: Response):
    return _ledger(body, request, response)


@router.post("/breakdown")
def breakdown(body: Breakdown, request: Request, response: Response):
    return _ledger(body, request, response)


@router.post("/agreements")
def record_agreement(body: Agreement, request: Request, response: Response):
    return _ledger(body, request, response)


@router.post("/payments")
def record_payment(body: Payment, request: Request, response: Response):
    return _ledger(body, request, response)
