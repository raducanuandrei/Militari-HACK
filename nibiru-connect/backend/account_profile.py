"""Private onboarding preferences, separate from opt-in public booking details."""
import re
import secrets
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator

from .member_connect import Token, _account, _context, _store
from .member_directory import PORTFOLIO_LIMIT, Role, draft_row, portfolio_text
from .offers import PrivateOfferRoute

PREFIX = "/api/v1/partners/account-profile"
router = APIRouter(prefix=PREFIX, route_class=PrivateOfferRoute)
UNSAFE = re.compile(r"[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069\ud800-\udfff]")
CREATED_AT_CLAIM = "https://synq.app/created_at"


def signed_up_during_login(identity, started, now):
    """Only trust creation time from the verified ID token, never a missing profile."""
    created = identity.get(CREATED_AT_CLAIM)
    if not isinstance(created, str) or not isinstance(started, (float, int)):
        return False
    try:
        when = datetime.fromisoformat(created)
        return when.tzinfo is not None and started <= when.timestamp() <= now
    except (ValueError, OverflowError, OSError):
        return False


def register_listing_invitation(subject: str):
    # Subject-scoped for the lifetime of the account, even after an org change.
    with _store(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS synq_listing_invitations (
            owner TEXT PRIMARY KEY, shown INTEGER NOT NULL DEFAULT 0)""")
        db.execute("INSERT OR IGNORE INTO synq_listing_invitations(owner) VALUES(?)",
                   (_account(subject, {}),))


def invitation_pending(subject: str) -> bool:
    with _store() as db:
        if not db or not db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_listing_invitations'").fetchone():
            return False
        return bool(db.execute("SELECT 1 FROM synq_listing_invitations WHERE owner=? AND shown=0",
                               (_account(subject, {}),)).fetchone())


class ClaimInvitation(BaseModel):
    model_config = ConfigDict(extra="forbid")


@router.post("/listing-invitation")
def claim_invitation(body: ClaimInvitation, request: Request, response: Response):
    _context(request, response)
    subject = request.session["sub"]
    if not invitation_pending(subject):
        return {"show": False}
    with _store(write=True) as db:
        # Two devices can both have read "pending"; only one may display it.
        changed = db.execute("UPDATE synq_listing_invitations SET shown=1 WHERE owner=? AND shown=0",
                             (_account(subject, {}),))
        return {"show": changed.rowcount == 1}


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
    tags: str = Field(default="", max_length=140)
    social: str = Field(default="", max_length=180)
    colors: str = Field(default="", max_length=100)

    @field_validator("rateEur")
    @classmethod
    def rate(cls, value):
        value = _clean(value, 12).replace(",", ".")
        if value and not re.fullmatch(r"[0-9]{1,9}(?:\.[0-9]{1,2})?", value):
            raise ValueError("Invalid price")
        return value

    @field_validator("offerings", "portfolio", "audience", "tags", "social", "colors")
    @classmethod
    def text(cls, value, info):
        return _clean(value, {"offerings": 180, "portfolio": 300, "audience": 140, "tags": 140,
                              "social": 180, "colors": 100}[info.field_name])


AccountRole = Literal["brand", "artist", "creator", "festival"]
Category = Literal["Muzică și festivaluri", "Sport și fitness", "Business și tehnologie",
                   "Food & lifestyle", "Cultură și comunitate"]


class PrivateProfile(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: AccountRole
    name: str = Field(min_length=1, max_length=70)
    category: Category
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


class Draft(BaseModel):
    """An incomplete, private working copy. Never returned in directory searches."""
    model_config = ConfigDict(extra="forbid", strict=True)
    name: str = Field(max_length=70)
    role: Role | None
    service: str = Field(max_length=600)
    feeCents: int | None = Field(ge=0, le=1_000_000_000)
    portfolio: str = Field(default="", max_length=PORTFOLIO_LIMIT)

    _valid_portfolio = field_validator("portfolio")(portfolio_text)

    @field_validator("name", "service")
    @classmethod
    def text(cls, value, info):
        return _clean(value, 70 if info.field_name == "name" else 600)


class DraftUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    viewer: Token
    revision: Token | None
    draft: Draft


@router.get("/listing-draft")
def read_draft(request: Request, response: Response):
    viewer, _ = _context(request, response)
    with _store() as db:
        row = draft_row(db, viewer)
        if not row:
            return {"viewer": viewer, "revision": None, "draft": None}
        try:
            draft = Draft.model_validate_json(row["info"])
        except ValidationError:
            raise HTTPException(503, "Draft unavailable.") from None
        return {"viewer": viewer, "revision": row["revision"], "draft": draft.model_dump(exclude_unset=True)}


@router.post("/listing-draft")
def save_draft(body: DraftUpdate, request: Request, response: Response):
    viewer, _ = _context(request, response)
    if body.viewer != viewer:
        raise HTTPException(409, "Account changed.")
    with _store(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS synq_listing_drafts (
            owner TEXT PRIMARY KEY, revision TEXT NOT NULL, info TEXT NOT NULL)""")
        row = draft_row(db, viewer)
        if body.revision != (row["revision"] if row else None):
            raise HTTPException(409, "Draft changed.")
        revision = secrets.token_urlsafe(24)
        db.execute("INSERT OR REPLACE INTO synq_listing_drafts VALUES(?,?,?)",
                   (viewer, revision, body.draft.model_dump_json(exclude_unset=True)))
        return {"viewer": viewer, "revision": revision, "draft": body.draft.model_dump(exclude_unset=True)}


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


# Preferences have their own revision so onboarding cannot overwrite a user's profile.
# Stable product keys shared with personalization/model.ts so saved choices survive copy changes.
INTENT_ROLE = {
    key: role for role, keys in {
        "brand": ("brand_copromote", "brand_cobuild", "event_artists", "brand_artist_ambassador",
                  "campaign_creators", "creator_conversions", "sponsor_festival", "festival_activation"),
        "artist": ("artist_brands", "artist_ambassadorship", "artist_feature", "artist_costage",
                   "artist_release_content", "artist_video", "play_festivals", "artist_new_markets"),
        "creator": ("paid_campaigns", "creator_affiliate", "creator_music_content", "creator_soundtrack",
                    "content_partners", "creator_copromote", "creator_festival_coverage", "creator_festival_booking"),
        "festival": ("find_sponsors", "festival_brand_activation", "build_lineup", "find_headliner",
                     "promote_festival", "sell_festival_tickets", "festival_coproduce", "festival_exchange"),
    }.items() for key in keys
}


class DiscoveryPreferences(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    role: AccountRole
    intent: str = Field(max_length=32)
    category: Category | Literal[""] = ""
    city: str = Field(default="", max_length=100)

    @field_validator("intent")
    @classmethod
    def validate_intent(cls, value, info):
        if value not in INTENT_ROLE or INTENT_ROLE[value] != info.data.get("role"):
            raise ValueError("Invalid goal for this role")
        return value

    @field_validator("city")
    @classmethod
    def validate_city(cls, value):
        return _clean(value, 100)


class PreferenceUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    viewer: Token
    revision: Token | None
    preferences: DiscoveryPreferences | None


@router.get("/discovery")
def read_preferences(request: Request, response: Response):
    viewer, _ = _context(request, response)
    with _store() as db:
        row = None
        if db and db.execute("SELECT 1 FROM sqlite_master WHERE name='synq_discovery_preferences'").fetchone():
            row = db.execute("SELECT revision, info FROM synq_discovery_preferences WHERE owner=?", (viewer,)).fetchone()
        if not row:
            return {"viewer": viewer, "revision": None, "preferences": None}
        try:
            preferences = DiscoveryPreferences.model_validate_json(row["info"])
        except ValidationError:
            raise HTTPException(503, "Preferences unavailable.") from None
        return {"viewer": viewer, "revision": row["revision"], "preferences": preferences}


@router.post("/discovery")
def save_preferences(body: PreferenceUpdate, request: Request, response: Response):
    viewer, _ = _context(request, response)
    if body.viewer != viewer:
        raise HTTPException(409, "Account changed.")
    with _store(write=True) as db:
        db.execute("""CREATE TABLE IF NOT EXISTS synq_discovery_preferences (
            owner TEXT PRIMARY KEY, revision TEXT NOT NULL, info TEXT NOT NULL)""")
        row = db.execute("SELECT revision FROM synq_discovery_preferences WHERE owner=?", (viewer,)).fetchone()
        if body.revision != (row["revision"] if row else None):
            raise HTTPException(409, "Preferences changed.")
        if body.preferences is None:
            db.execute("DELETE FROM synq_discovery_preferences WHERE owner=?", (viewer,))
            return {"viewer": viewer, "revision": None, "preferences": None}
        revision = secrets.token_urlsafe(24)
        db.execute("INSERT OR REPLACE INTO synq_discovery_preferences VALUES(?,?,?)",
                   (viewer, revision, body.preferences.model_dump_json()))
        return {"viewer": viewer, "revision": revision, "preferences": body.preferences}
