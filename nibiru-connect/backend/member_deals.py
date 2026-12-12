"""Private, two-party negotiation and immutable accepted-version dossiers."""
import hashlib
import json
import secrets
import time
from datetime import date
from typing import Annotated, Literal

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator, model_validator

from . import offers
from .member_directory import Token

MAX_VERSIONS = 64
VERSION = Annotated[StrictInt, Field(ge=0, le=MAX_VERSIONS)]


class Terms(BaseModel):
    # This is the entire shared offer schema. Internal budgets, notes, margin,
    # raw brief, actor and origin IDs are not accepted as offer terms.
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    feeCents: Annotated[StrictInt, Field(ge=0, le=1_000_000_000)]
    service: str = Field(min_length=1, max_length=160)
    deliverables: str = Field(min_length=1, max_length=1800)
    deadline: str = Field(pattern=r"^[0-9]{4}-[0-9]{2}-[0-9]{2}$")
    rights: str = Field(max_length=600)
    exclusivity: str = Field(max_length=600)

    @field_validator("deadline")
    @classmethod
    def calendar_day(cls, value):
        date.fromisoformat(value)
        return value


class Action(BaseModel):
    model_config = ConfigDict(extra="forbid")

    viewer: Token
    revision: Token
    expectedVersion: VERSION
    requestId: Token
    action: Literal["propose", "accept"]
    terms: Terms | None = None

    @model_validator(mode="after")
    def validate_action(self):
        if (self.action == "propose") != (self.terms is not None):
            raise ValueError("Only a proposal can contain terms.")
        return self


def prepare(db):
    db.execute("""CREATE TABLE IF NOT EXISTS synq_deal_versions (
        thread TEXT NOT NULL, version INTEGER NOT NULL, proposer TEXT NOT NULL,
        terms TEXT NOT NULL, sent INTEGER NOT NULL, PRIMARY KEY(thread, version))""")
    db.execute("""CREATE TABLE IF NOT EXISTS synq_deal_dossiers (
        thread TEXT PRIMARY KEY NOT NULL, dossier TEXT UNIQUE NOT NULL, version INTEGER NOT NULL,
        accepted_by TEXT NOT NULL, accepted INTEGER NOT NULL, terms TEXT NOT NULL)""")
    db.execute("""CREATE TABLE IF NOT EXISTS synq_deal_requests (
        actor TEXT NOT NULL, nonce TEXT NOT NULL, fingerprint TEXT NOT NULL, sent INTEGER NOT NULL,
        PRIMARY KEY(actor, nonce))""")
    db.execute("CREATE INDEX IF NOT EXISTS synq_deal_req_actor_time ON synq_deal_requests(actor,sent)")


def available(db):
    return db is not None and db.execute(
        "SELECT 1 FROM sqlite_master WHERE name='synq_deal_versions'").fetchone() is not None


def thread_for(db, thread_id, viewer):
    row = db.execute("""SELECT id, partner, holder, author FROM synq_threads
                    WHERE id=? AND (author=? OR holder=?)""",
                    (thread_id, viewer, viewer)).fetchone() if db is not None else None
    if row is None or not row["partner"].startswith("member-"):
        raise HTTPException(404, "Conversation unavailable.")
    return row


def dossier_view(row):
    return {
        "id": row["dossier"], "threadId": row["thread"], "acceptedVersion": row["version"],
        "acceptedAt": offers._date(row["accepted"]), "terms": Terms.model_validate_json(row["terms"]).model_dump(),
        "status": "agreed",
    }


def dossier_for(db, thread_id):
    return db.execute("SELECT * FROM synq_deal_dossiers WHERE thread=?", (thread_id,)).fetchone() if available(db) else None


def projection(db, thread_id, viewer):
    rows = db.execute("""SELECT version, proposer, terms, sent FROM synq_deal_versions
                         WHERE thread=? ORDER BY version""", (thread_id,)).fetchall() if available(db) else []
    dossier = dossier_for(db, thread_id)
    return {
        "viewer": viewer, "threadId": thread_id,
        "versions": [{"version": r["version"], "mine": r["proposer"] == viewer,
                      "sentAt": offers._date(r["sent"]), "terms": Terms.model_validate_json(r["terms"]).model_dump()}
                     for r in rows],
        "acceptedVersion": dossier["version"] if dossier else None,
        "dossierId": dossier["dossier"] if dossier else None,
    }


def list_dossiers(db, viewer):
    if not available(db):
        return []
    rows = db.execute("""SELECT d.* FROM synq_deal_dossiers d JOIN synq_threads t ON t.id=d.thread
                        WHERE t.author=? OR t.holder=? ORDER BY d.accepted DESC,d.dossier LIMIT 50""",
                      (viewer, viewer))
    return [dossier_view(row) for row in rows]


def apply(db, thread_id, viewer, body, active):
    # _store(write=True) serializes comparison, version insertion and dossier
    # creation in one transaction. Retry may never become a second action.
    payload = body.model_dump(mode="json", exclude={"viewer", "requestId"})
    fingerprint = hashlib.sha256(json.dumps([thread_id, payload], sort_keys=True).encode()).hexdigest()
    prior = db.execute("SELECT fingerprint FROM synq_deal_requests WHERE actor=? AND nonce=?",
                       (viewer, body.requestId)).fetchone()
    if prior:
        if prior["fingerprint"] != fingerprint:
            raise HTTPException(409, "This request was already used.")
        return projection(db, thread_id, viewer)

    if not active:
        raise HTTPException(409, "Reload the profile and review before continuing.")
    if dossier_for(db, thread_id):
        raise HTTPException(409, "Terms have already been agreed.")
    last = db.execute("""SELECT version, proposer, terms FROM synq_deal_versions
                        WHERE thread=? ORDER BY version DESC LIMIT 1""", (thread_id,)).fetchone()
    latest = last["version"] if last else 0
    if body.expectedVersion != latest:
        raise HTTPException(409, "Reload the latest offer before continuing.")

    now = time.time()
    if db.execute("SELECT count(*) FROM synq_deal_requests WHERE actor=? AND sent>?",
                  (viewer, now - 60)).fetchone()[0] >= 24:
        raise HTTPException(429, "Too many negotiation changes.")
    if body.action == "propose":
        if latest >= MAX_VERSIONS:
            raise HTTPException(409, "This conversation reached its version limit.")
        db.execute("INSERT INTO synq_deal_versions VALUES(?,?,?,?,?)",
                   (thread_id, latest + 1, viewer, body.terms.model_dump_json(), now))
    else:
        if not last or last["proposer"] == viewer:
            raise HTTPException(403, "Only the other participant can accept this offer.")
        db.execute("INSERT INTO synq_deal_dossiers VALUES(?,?,?,?,?,?)",
                   (thread_id, secrets.token_urlsafe(24), latest, viewer, now, last["terms"]))
    db.execute("INSERT INTO synq_deal_requests VALUES(?,?,?,?)", (viewer, body.requestId, fingerprint, now))
    return projection(db, thread_id, viewer)
