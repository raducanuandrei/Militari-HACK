"""Private in-app alerts for tracked briefs and follow-ups. No paid/background search."""
from contextlib import contextmanager
from datetime import date, datetime, timedelta
import json
import os
from pathlib import Path
from typing import Annotated
import secrets
import sqlite3

from . import durable_db
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from .discovery import ArtistType, EventBrief, TargetKind, catalog_partners, normalize

router = APIRouter(prefix="/api/v1/partners/watch")
CAP = 12


class Watch(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    title: str = Field(min_length=1, max_length=120)
    category: str = Field(min_length=1, max_length=80)
    city: str = Field(default="", max_length=100)
    goal: str = Field(default="", max_length=120)
    targetKind: TargetKind = "brand"
    genre: str = Field(default="", max_length=100)
    genres: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=8)
    artistType: ArtistType = ""
    eventDate: date | None = None
    budgetEur: float | None = Field(default=None, ge=0, le=10_000_000, allow_inf_nan=False)
    partnerName: str = Field(default="", max_length=120)
    followupDate: date | None = None


def _today() -> date:
    return datetime.now(ZoneInfo("Europe/Bucharest")).date()


def _owner(request: Request, create=False):
    subject = request.session.get("sub")
    if subject:
        return "user:" + subject
    if os.getenv("AUTH_DISABLED", "false").lower() != "true":
        raise HTTPException(401, "Intră în cont.")
    token = request.session.get("watch_demo_token")
    if not token and create:
        token = secrets.token_urlsafe(24)
        request.session["watch_demo_token"] = token
    return "demo:" + token if token else None


def _write(request: Request, *, json_required=False):
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site" or (origin and origin != str(request.base_url).rstrip("/")):
        raise HTTPException(403, "Cerere din altă origine.")
    if json_required and request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "Format JSON necesar.")


@contextmanager
def _db():
    override = os.getenv("NIBIRU_WATCH_DB")
    state = Path(os.getenv("XDG_STATE_HOME") or Path.home() / ".local" / "state")
    path = Path(override).expanduser() if override else state / "nibiru-sync" / "watch.sqlite3"
    db = None
    try:
        remote = durable_db.remote_config()
        if remote:
            db = durable_db.connect_remote(remote)
        else:
            path.parent.mkdir(parents=True, mode=0o700, exist_ok=True)
            fd = os.open(path, os.O_CREAT | os.O_WRONLY, 0o600)
            os.close(fd)
            db = sqlite3.connect(path, timeout=4)
            db.row_factory = sqlite3.Row
        db.execute("""CREATE TABLE IF NOT EXISTS watches (
            owner TEXT NOT NULL, id TEXT NOT NULL, payload TEXT NOT NULL, seen TEXT NOT NULL,
            PRIMARY KEY(owner,id), UNIQUE(owner,payload)
        )""")
        yield db
        db.commit()
    except (OSError, sqlite3.Error) as exc:
        raise HTTPException(503, "Urmărirea nu este disponibilă momentan.") from exc
    finally:
        if db is not None:
            db.close()


def _candidates(data: Watch):
    if data.followupDate or (data.eventDate and data.eventDate < _today()):
        return {}
    brief = EventBrief(**data.model_dump(exclude={"partnerName", "followupDate"}, exclude_none=True))
    return {normalize(p.name): p.name for p in catalog_partners(brief, limit=5)}


def _id_check(value):
    if not 16 <= len(value) <= 64 or not value.isascii() or not all(c.isalnum() or c in "_-" for c in value):
        raise HTTPException(404, "Urmărirea nu există.")


@router.post("", status_code=201)
def create(body: Watch, request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    _write(request, json_required=True)
    if bool(body.partnerName) != bool(body.followupDate):
        raise HTTPException(422, "Completează partenerul și data pentru follow-up.")
    today = _today()
    if body.followupDate and not today <= body.followupDate <= today + timedelta(days=366):
        raise HTTPException(422, "Alege o dată de follow-up din următoarele 12 luni.")
    owner = _owner(request, True)
    # Preserve the legacy identity for existing single-choice watches.
    if body.targetKind != "artist":
        body.artistType = ""
    if body.genres:
        body.genre = body.genres[0]
    omit = set()
    if len(body.genres) <= 1:
        omit.add("genres")
    if not body.artistType:
        omit.add("artistType")
    payload = body.model_dump_json(exclude=omit)
    with _db() as db:
        db.execute("BEGIN IMMEDIATE")
        row = db.execute("SELECT id FROM watches WHERE owner=? AND payload=?", (owner, payload)).fetchone()
        if row:
            return {"id": row["id"]}
        if db.execute("SELECT COUNT(*) FROM watches WHERE owner=?", (owner,)).fetchone()[0] >= CAP:
            raise HTTPException(409, "Ai ajuns la limita de 12 urmăriri.")
        token = secrets.token_urlsafe(18)
        db.execute("INSERT INTO watches VALUES (?,?,?,?)", (owner, token, payload, json.dumps(sorted(_candidates(body)))))
    return {"id": token}


@router.get("")
def inbox(request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    owner = _owner(request)
    if not owner:
        return {"items": []}
    with _db() as db:
        rows = db.execute("SELECT id, payload, seen FROM watches WHERE owner=? ORDER BY rowid DESC", (owner,)).fetchall()
    items = []
    for row in rows:
        watch = Watch.model_validate_json(row["payload"])
        options = _candidates(watch)
        seen = set(json.loads(row["seen"]))
        items.append({"id": row["id"], "title": watch.title, "category": watch.category,
                      "targetKind": watch.targetKind, "newPartners": [name for key, name in options.items() if key not in seen],
                      "partnerName": watch.partnerName, "followupDate": watch.followupDate,
                      "followupDue": bool(watch.followupDate and watch.followupDate <= _today()),
                      "ended": bool(watch.eventDate and watch.eventDate < _today())})
    return {"items": items}


@router.post("/{watch_id}/seen")
def seen(watch_id: str, request: Request, response: Response):
    response.headers["Cache-Control"] = "no-store"
    _write(request)
    _id_check(watch_id)
    with _db() as db:
        db.execute("BEGIN IMMEDIATE")
        owner = _owner(request)
        row = db.execute("SELECT payload, seen FROM watches WHERE owner=? AND id=?", (owner, watch_id)).fetchone()
        if not row:
            raise HTTPException(404, "Urmărirea nu există.")
        keys = set(json.loads(row["seen"])) | _candidates(Watch.model_validate_json(row["payload"])).keys()
        db.execute("UPDATE watches SET seen=? WHERE owner=? AND id=?", (json.dumps(sorted(keys)), owner, watch_id))
    return {"ok": True}


@router.delete("/{watch_id}", status_code=204)
def remove(watch_id: str, request: Request):
    _write(request)
    _id_check(watch_id)
    with _db() as db:
        count = db.execute("DELETE FROM watches WHERE owner=? AND id=?", (_owner(request), watch_id)).rowcount
        if not count:
            raise HTTPException(404, "Urmărirea nu există.")
    return Response(status_code=204, headers={"Cache-Control": "no-store"})
