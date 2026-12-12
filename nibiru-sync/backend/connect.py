"""Opt-in booking cards and private member-to-member messages.

Bindings are provisioned by an operator after identity verification, never from
the per-tab profile, search result name, request headers, or contact URL.
"""
import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
from contextlib import contextmanager
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

from . import offers
from .contracts.routes import Organization
from .discovery import _id
from .discovery_catalog import CATALOG

PREFIX = "/api/v1/partners/connect"
router = APIRouter(prefix=PREFIX, route_class=offers.PrivateOfferRoute)
CATALOG_NAMES = {_id(p.target_kind, p.name): p.name for p in CATALOG}
Token = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{20,64}$")]


class Booking(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    feeCents: Annotated[StrictInt, Field(ge=0, le=1_000_000_000)] | None
    details: str = Field(max_length=600)
    dates: dict[str, Literal["available", "busy"]] = Field(max_length=60)

    @field_validator("dates")
    @classmethod
    def calendar(cls, value):
        for day in value:
            if date.fromisoformat(day).isoformat() != day:
                raise ValueError("Invalid calendar date")
        return value


class Target(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    viewer: Token
    partnerId: str = Field(min_length=1, max_length=120)


class Publish(Target):
    revision: Token | None
    booking: Booking | None  # Explicit null withdraws the listing and incoming contact.


class DirectMessage(Target):
    revision: Token
    threadId: Token | None = None
    requestId: Token
    message: str = Field(min_length=1, max_length=2000)


def _mapping(key):
    try:
        data = json.loads(os.getenv(key, "{}"))
    except ValueError:
        data = None
    if not isinstance(data, dict):
        raise HTTPException(503, "Connect configuration unavailable.")
    return data


def _account(subject, memberships):
    org = memberships.get(subject)
    if subject in memberships and (not isinstance(org, str) or not Organization.fullmatch(org)):
        raise HTTPException(503, "Connect organization unavailable.")
    # Like private owner offers, scoped to an individual, not every org member.
    # A reassigned org also cannot inherit the prior context's conversations.
    return hashlib.sha256(json.dumps(["synq:account:v1", subject, org]).encode()).hexdigest()


def _context(request, response):
    if os.getenv("AUTH_DISABLED", "false").lower() == "true":
        raise HTTPException(403, "Private account required.")
    origin = request.headers.get("origin")
    # Use the ASGI origin, not user-supplied forwarding headers. Behind TLS,
    # configure the server to trust only its actual reverse proxy.
    if (request.headers.get("sec-fetch-site") == "cross-site"
            or ((request.method == "POST" or origin is not None)
                and origin != str(request.base_url).rstrip("/"))):
        raise HTTPException(403, "Same origin required.")
    subject = request.scope.get("session", {}).get("sub")
    if not isinstance(subject, str) or not subject.strip():
        raise HTTPException(401, "Please sign in.")
    response.headers["Vary"] = "Cookie"
    memberships = _mapping("NIBIRU_CONTRACT_ORGANIZATIONS")
    bindings = {}
    aliases = set()
    for key, entry in _mapping("SYNQ_VERIFIED_PARTNERS").items():
        if key not in CATALOG_NAMES or not isinstance(entry, dict):
            raise HTTPException(503, "Invalid partner binding.")
        owner, wikidata = entry.get("subject"), entry.get("wikidata")
        if (not isinstance(owner, str) or not owner.strip()
                or (wikidata is not None and (not isinstance(wikidata, str)
                    or not re.fullmatch(r"Q[1-9][0-9]{0,11}", wikidata) or wikidata in aliases))):
            raise HTTPException(503, "Invalid partner identity.")
        if wikidata:
            aliases.add(wikidata)
        bindings[key] = (_account(owner, memberships), wikidata)
    return _account(subject, memberships), bindings


@contextmanager
def _store(write=False):
    if not write:
        path = offers._db_path()
        if not path.exists():
            yield None
            return
        db = None
        try:
            db = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
            db.row_factory = sqlite3.Row
            if not db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_listings'").fetchone():
                yield None
                return
            yield db
        except (sqlite3.Error, OSError) as exc:
            raise HTTPException(503, "Connect storage unavailable.") from exc
        finally:
            if db is not None:
                db.close()
        return
    with offers._db() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS synq_listings (
            partner TEXT PRIMARY KEY, holder TEXT NOT NULL, revision TEXT NOT NULL,
            info TEXT NOT NULL, updated INTEGER NOT NULL)""")
        db.execute("""CREATE TABLE IF NOT EXISTS synq_threads (
            id TEXT PRIMARY KEY, partner TEXT NOT NULL, holder TEXT NOT NULL,
            author TEXT NOT NULL, UNIQUE(partner, holder, author))""")
        db.execute("""CREATE TABLE IF NOT EXISTS synq_messages (
            id INTEGER PRIMARY KEY, thread TEXT NOT NULL, author TEXT NOT NULL,
            nonce TEXT NOT NULL, body TEXT NOT NULL, sent INTEGER NOT NULL, UNIQUE(author, nonce))""")
        db.execute("CREATE INDEX IF NOT EXISTS synq_by_thread ON synq_messages(thread,id)")
        db.execute("CREATE INDEX IF NOT EXISTS synq_by_author ON synq_messages(author,sent)")
        yield db


def _changed():
    return HTTPException(409, "Reload the profile and review before continuing.")


def _listings(db, viewer, bindings):
    published = []
    own = []
    for key, (holder, qid) in bindings.items():
        identity = {"partnerId": key, "name": CATALOG_NAMES[key]}
        if holder == viewer:
            own.append(identity)
        if db is None:
            continue
        row = db.execute("SELECT * FROM synq_listings WHERE partner=? AND holder=?", (key, holder)).fetchone()
        if row:
            published.append({**identity, "liveId": f"wd-{qid}" if qid else None,
                              "revision": row["revision"], "updatedAt": offers._date(row["updated"]),
                              "booking": Booking.model_validate_json(row["info"])})
    return {"viewer": viewer, "own": own, "published": published}


@router.get("/directory")
def directory(request: Request, response: Response):
    viewer, bindings = _context(request, response)
    with _store() as db:
        return _listings(db, viewer, bindings)


@router.post("/profile")
def publish(body: Publish, request: Request, response: Response):
    viewer, bindings = _context(request, response)
    if (body.viewer != viewer or body.partnerId not in bindings
            or bindings[body.partnerId][0] != viewer):
        raise HTTPException(403, "Verified owner required.")
    with _store(write=True) as db:
        existing = db.execute("SELECT revision FROM synq_listings WHERE partner=? AND holder=?",
                              (body.partnerId, viewer)).fetchone()
        if body.revision != (existing["revision"] if existing else None):
            raise _changed()
        if body.booking is not None:
            db.execute("INSERT OR REPLACE INTO synq_listings VALUES(?,?,?,?,?)",
                       (body.partnerId, viewer, secrets.token_urlsafe(24),
                        body.booking.model_dump_json(), int(time.time())))
        elif existing:
            db.execute("DELETE FROM synq_listings WHERE partner=? AND holder=?", (body.partnerId, viewer))
        return _listings(db, viewer, bindings)


@router.post("/messages")
def send(body: DirectMessage, request: Request, response: Response):
    viewer, bindings = _context(request, response)
    if body.viewer != viewer or body.partnerId not in bindings:
        raise _changed()
    holder = bindings[body.partnerId][0]
    with _store(write=True) as db:
        current = db.execute("SELECT revision FROM synq_listings WHERE partner=? AND holder=?",
                             (body.partnerId, holder)).fetchone()
        if not current or body.revision != current["revision"]:
            raise _changed()
        if body.threadId is not None:
            row = db.execute("""SELECT id FROM synq_threads WHERE id=? AND partner=? AND holder=?
                                AND (author=? OR holder=?)""",
                             (body.threadId, body.partnerId, holder, viewer, viewer)).fetchone()
            if not row:
                raise HTTPException(404, "Conversation unavailable.")
        else:
            if holder == viewer:
                raise HTTPException(403, "Choose another account.")
            db.execute("INSERT OR IGNORE INTO synq_threads VALUES(?,?,?,?)",
                       (secrets.token_urlsafe(24), body.partnerId, holder, viewer))
            row = db.execute("SELECT id FROM synq_threads WHERE partner=? AND holder=? AND author=?",
                             (body.partnerId, holder, viewer)).fetchone()
        thread = row["id"]
        prior = db.execute("SELECT thread,body FROM synq_messages WHERE author=? AND nonce=?",
                           (viewer, body.requestId)).fetchone()
        if prior:
            if prior["thread"] != thread or prior["body"] != body.message:
                raise _changed()
        else:
            now = int(time.time())
            if db.execute("SELECT count(*) FROM synq_messages WHERE author=? AND sent>?",
                          (viewer, now - 60)).fetchone()[0] >= 12:
                raise HTTPException(429, "Too many messages.")
            db.execute("INSERT INTO synq_messages(thread,author,nonce,body,sent) VALUES(?,?,?,?,?)",
                       (thread, viewer, body.requestId, body.message, now))
        return {"threadId": thread}


@router.get("/inbox")
def inbox(request: Request, response: Response):
    viewer, bindings = _context(request, response)
    result = []
    with _store() as db:
        if db is None:
            return {"viewer": viewer, "threads": []}
        threads = db.execute("""SELECT t.*, l.revision,
            (SELECT max(m.id) FROM synq_messages m WHERE m.thread=t.id) AS latest
            FROM synq_threads t LEFT JOIN synq_listings l ON l.partner=t.partner AND l.holder=t.holder
            WHERE t.author=? OR t.holder=? ORDER BY latest DESC LIMIT 50""", (viewer, viewer))
        for row in threads:
            key = row["partner"]
            active = key in bindings and bindings[key][0] == row["holder"]
            if not active and row["holder"] == viewer:
                continue  # Revoked identity cannot receive or retrieve inbound messages.
            messages = db.execute("""SELECT body, sent, author FROM synq_messages
                                     WHERE thread=? ORDER BY id DESC LIMIT 25""", (row["id"],)).fetchall()
            result.append({"threadId": row["id"], "partnerId": key, "name": CATALOG_NAMES.get(key, "SYNQ"),
                           "received": viewer == row["holder"], "revision": row["revision"] if active else None,
                           "messages": [{"text": m["body"], "mine": m["author"] == viewer,
                                         "sentAt": offers._date(m["sent"])} for m in reversed(messages)]})
    return {"viewer": viewer, "threads": result}
