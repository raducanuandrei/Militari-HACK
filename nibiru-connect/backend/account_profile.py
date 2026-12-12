"""Private onboarding preferences, separate from opt-in public booking details."""
import re
import secrets
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from .member_connect import Token, _context, _store
from .offers import PrivateOfferRoute

PREFIX = "/api/v1/partners/account-profile"
router = APIRouter(prefix=PREFIX, route_class=PrivateOfferRoute)
UNSAFE = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069\ud800-\udfff]")


def _clean(value: str, limit: int) -> str:
    # Browser maxlength and profileSession.ts use UTF-16 code units.
    if UNSAFE.search(value) or len(value.encode("utf-16-le")) > 2 * limit:
        raise ValueError("Invalid text")
    return value.strip()


class Details(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    rateEur: str = Field(default="", max_length=12)
    offerings: str = Field(default="", max_length=180)
    portfolio: str = Field(default="", max_length=300)
    audience: str = Field(default="", max_length=140)

    @field_validator("rateEur")
    @classmethod
    def rate(cls, value):
        value = _clean(value, 12).replace(",", ".")
        if value and not re.fullmatch(r"[0-9]{1,9}(?:\.[0-9]{1,2})?", value):
            raise ValueError("Invalid price")
        return value

    @field_validator("offerings", "portfolio", "audience")
    @classmethod
    def text(cls, value, info):
        return _clean(value, {"offerings": 180, "portfolio": 300, "audience": 140}[info.field_name])


class PrivateProfile(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: Literal["brand", "artist", "creator"]
    name: str = Field(min_length=1, max_length=70)
    category: Literal["Muzică și festivaluri", "Sport și fitness", "Business și tehnologie",
                      "Food & lifestyle", "Cultură și comunitate"]
    goal: Literal["Expunere", "Clienți noi", "Finanțare", "Produse și servicii"]
    details: Details = Field(default_factory=Details)

    @field_validator("name")
    @classmethod
    def name_required(cls, value):
        name = _clean(value, 70)
        if not name:
            raise ValueError("Missing name")
        return name


class Update(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    viewer: Token
    revision: Token | None
    profile: PrivateProfile | None  # Explicit null deletes only the private profile.


@router.get("")
def read(request: Request, response: Response):
    viewer, _ = _context(request, response)
    with _store() as db:
        row = None
        if db and db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_private_profiles'").fetchone():
            row = db.execute("SELECT revision, info FROM synq_private_profiles WHERE owner=?", (viewer,)).fetchone()
        if not row:
            return {"viewer": viewer, "revision": None, "profile": None}
        try:
            profile = PrivateProfile.model_validate_json(row["info"])
        except ValidationError:
            raise HTTPException(503, "Profile unavailable.") from None
        return {"viewer": viewer, "revision": row["revision"], "profile": profile.model_dump(exclude_defaults=True)}


@router.post("")
def save(body: Update, request: Request, response: Response):
    viewer, _ = _context(request, response)
    if body.viewer != viewer:
        raise HTTPException(409, "Account changed.")
    with _store(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS synq_private_profiles (
            owner TEXT PRIMARY KEY, revision TEXT NOT NULL, info TEXT NOT NULL)""")
        row = db.execute("SELECT revision FROM synq_private_profiles WHERE owner=?", (viewer,)).fetchone()
        if body.revision != (row["revision"] if row else None):
            raise HTTPException(409, "Profile changed.")
        if body.profile is None:
            db.execute("DELETE FROM synq_private_profiles WHERE owner=?", (viewer,))
            return {"viewer": viewer, "revision": None, "profile": None}
        revision = secrets.token_urlsafe(24)
        db.execute("INSERT OR REPLACE INTO synq_private_profiles VALUES(?,?,?)",
                   (viewer, revision, body.profile.model_dump_json(exclude_defaults=True)))
        return {"viewer": viewer, "revision": revision, "profile": body.profile.model_dump(exclude_defaults=True)}
