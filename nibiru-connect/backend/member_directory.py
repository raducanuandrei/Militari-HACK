"""Member aliases are opt-in, not ownership of a catalog or web identity."""
import json
import re
import secrets
import unicodedata
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt, field_validator

Token = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{20,64}$")]
Role = Literal["artist", "brand", "creator"]
PREFIX = "member-"
PORTFOLIO_LIMIT = 300
COMMERCIAL_FIELDS = {"service", "feeCents", "portfolio"}
_PORTFOLIO_UNSAFE = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069\ud800-\udfff]")
_PORTFOLIO_CONTACT = re.compile(r"https?://|\bwww\.|\bmailto:|[^\s@]+@[^\s@]+\.[^\s@]+", re.I)


def folded(value):
    return "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if c.isalnum())


def alias(value):
    value = unicodedata.normalize("NFKC", value)
    if (len(value) > 70 or len(folded(value)) < 2 or not any(c.isalpha() for c in value)
            or any(not c.isalnum() and c not in " .'-’&_" for c in value)):
        raise ValueError("Invalid member name.")
    return " ".join(value.split())

def portfolio_text(value):
    # Plain, opt-in case studies, not off-platform contact details.
    if (_PORTFOLIO_UNSAFE.search(value) or len(value.encode("utf-16-le")) > 2 * PORTFOLIO_LIMIT
            or _PORTFOLIO_CONTACT.search(unicodedata.normalize("NFKC", value))):
        raise ValueError("Invalid portfolio text.")
    return value.strip()


class Member(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=2, max_length=70)
    role: Role
    service: str = Field(default="", max_length=600)
    feeCents: Annotated[StrictInt, Field(ge=0, le=1_000_000_000)] | None = None
    portfolio: str = Field(default="", max_length=PORTFOLIO_LIMIT)

    _valid_portfolio = field_validator("portfolio")(portfolio_text)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        return alias(value)


class Publication(BaseModel):
    model_config = ConfigDict(extra="forbid")
    viewer: Token
    revision: Token | None
    draftRevision: Token | None = None
    member: Member | None  # Explicit null withdraws and stops incoming messages.


class Lookup(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    viewer: Token
    query: str = Field(min_length=2, max_length=70)
    role: Role | None = None

    @field_validator("query")
    @classmethod
    def validate_search(cls, value):
        return folded(alias(value))


def prepare(db):
    db.execute("""CREATE TABLE IF NOT EXISTS synq_members (
        partner TEXT PRIMARY KEY, holder TEXT NOT NULL UNIQUE, principal TEXT NOT NULL UNIQUE,
        revision TEXT NOT NULL, name TEXT NOT NULL, normalized TEXT NOT NULL, role TEXT NOT NULL,
        commercial TEXT NOT NULL DEFAULT '{}')""")
    # Keep prior opt-in aliases intact when adding the public-only fields.
    if "commercial" not in {row["name"] for row in db.execute("PRAGMA table_info(synq_members)")}:
        db.execute("ALTER TABLE synq_members ADD COLUMN commercial TEXT NOT NULL DEFAULT '{}'")
    db.execute("CREATE UNIQUE INDEX IF NOT EXISTS synq_member_code ON synq_members(substr(partner,-8))")


def draft_row(db, viewer):
    if db is not None and db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_listing_drafts'").fetchone():
        return db.execute("SELECT revision, info FROM synq_listing_drafts WHERE owner=?", (viewer,)).fetchone()
    return None


def available(db):
    # A read must work against an older database without forcing a migration.
    return db is not None and db.execute(
        "SELECT 1 FROM sqlite_master WHERE name='synq_members'").fetchone() is not None


def visible(row):
    # Never include the subject, organization, viewer key, email or profile details.
    commercial = json.loads(row["commercial"]) if "commercial" in row.keys() else {}
    return {"partnerId": row["partner"], "name": row["name"], "role": row["role"],
            "revision": row["revision"],
            **{field: commercial[field] for field in COMMERCIAL_FIELDS if field in commercial}}


def own(db, viewer):
    if available(db):
        row = db.execute("SELECT * FROM synq_members WHERE holder=?", (viewer,)).fetchone()
        if row:
            return visible(row)
    return None


def publish(db, viewer, principal, publication, existing):
    if publication is None:
        db.execute("DELETE FROM synq_members WHERE holder=?", (viewer,))
        return None
    # Fresh ID on re-publication, especially after organization reassignment.
    if existing:
        partner = existing["partnerId"]
    else:
        partner = PREFIX + secrets.token_hex(16)
        while db.execute("SELECT 1 FROM synq_members WHERE substr(partner,-8)=?", (partner[-8:],)).fetchone():
            partner = PREFIX + secrets.token_hex(16)
    db.execute("DELETE FROM synq_members WHERE principal=?", (principal,))
    details = {key: existing[key] for key in COMMERCIAL_FIELDS if existing and key in existing}
    details.update(publication.model_dump(include=COMMERCIAL_FIELDS, exclude_unset=True))
    db.execute("""INSERT INTO synq_members
               (partner, holder, principal, revision, name, normalized, role, commercial) VALUES(?,?,?,?,?,?,?,?)""",
               (partner, viewer, principal, secrets.token_urlsafe(24), publication.name,
                folded(publication.name), publication.role, json.dumps(details, ensure_ascii=False)))
    return own(db, viewer)


def current(row, scopes):
    return row and row["holder"] == scopes.get(row["principal"], row["principal"])


def resolve(db, partner, scopes):
    row = db.execute("SELECT * FROM synq_members WHERE partner=?", (partner,)).fetchone()
    return row if current(row, scopes) else None


def search(db, body, scopes):
    if not available(db):
        return []
    # Literal, non-empty search. Do not send the entire directory to the client.
    rows = db.execute("""SELECT * FROM synq_members WHERE holder<>? AND instr(normalized, ?) > 0
        AND (? IS NULL OR role=?) ORDER BY normalized<>?, normalized, partner""",
                      (body.viewer, body.query, body.role, body.role, body.query))
    matches = []
    for row in rows:
        if current(row, scopes):
            matches.append(visible(row))
            if len(matches) == 12:
                break
    return matches
