"""Private, two-party campaign snapshots. All commercial decisions run in the shared TS engine."""

import json
import os
import smtplib
import ssl
import subprocess
import uuid
from contextlib import contextmanager
from email.message import EmailMessage
from pathlib import Path
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    HttpUrl,
    FutureDatetime,
    model_validator,
)

from . import offers

ROOT = Path(__file__).parent


def identity(request: Request):
    sub = request.session.get("sub")
    if not sub:
        raise HTTPException(401)
    return sub


@contextmanager
def database():
    # Use the same state file as profiles, private offers and member deals.
    # Legacy data must be migrated explicitly; never open a parallel default DB.
    with offers._db() as db:
        db.execute("BEGIN IMMEDIATE")
        db.execute("""CREATE TABLE IF NOT EXISTS threads(
            id TEXT PRIMARY KEY, owner TEXT, peer TEXT, campaign TEXT,
            data TEXT, UNIQUE(owner,campaign))""")
        yield db


def member(db, key, user):
    row = db.execute(
        "SELECT * FROM threads WHERE id=? AND (owner=? OR peer=?)", (key, user, user)
    ).fetchone()
    if not row:
        raise HTTPException(404)
    t = json.loads(row["data"])
    owner = user == row["owner"]
    if not owner and not t["log"]:
        raise HTTPException(404)
    return t, owner


def view(t, owner):
    # Local campaign IDs are scoped to their creator. Never coalesce incoming
    # campaigns with a recipient's own drafts or share the raw source brief.
    if not owner:
        brief = {key: value for key, value in t["c"]["brief"].items()
                 if key in {"brandName", "category", "dateFrom", "dateTo", "city",
                            "adultOnlyProduct", "rights", "wantsExclusivity"}}
        c = dict(t["c"], id="incoming-" + t["id"], text="", brief=brief)
        if not any(e.get("offer") for e in t["log"]):
            c["proposal"] = dict(c["proposal"], sections=[])
        t = dict(t, c=c)
    return dict(t, mine=owner)


def save(db, thread):
    db.execute(
        "UPDATE threads SET data=? WHERE id=?", (json.dumps(thread), thread["id"])
    )


def engine(**body):
    try:
        proc = subprocess.run(
            ["node", ROOT / "generated/server.js"],
            input=json.dumps(body),
            text=True,
            capture_output=True,
            timeout=5,
            env={"PATH": os.environ["PATH"]},
        )
    except (OSError, subprocess.TimeoutExpired):
        raise HTTPException(503)
    if "MODULE_NOT_FOUND" in proc.stderr:
        raise HTTPException(503, "Motorul comercial nu este compilat")
    if proc.returncode:
        raise HTTPException(409, "Condiții sau versiune nevalide")
    return json.loads(proc.stdout)


class Input(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_max_length=6000, str_strip_whitespace=True
    )

    @model_validator(mode="after")
    def clean(self):
        for v in self.__dict__.values():
            if isinstance(v, str) and any(ord(c) < 32 and c not in "\r\n\t" for c in v):
                raise ValueError("Invalid text")
        return self


class Section(Input):
    title: str = Field(max_length=120)
    body: str


class Meeting(Input):
    title: str = Field(min_length=1, max_length=160)
    start: FutureDatetime
    minutes: int = Field(ge=5, le=480)
    url: HttpUrl | Literal[""]
    notes: str


class Attachment(Input):
    name: str = Field(pattern=r"^[\w -]{1,80}\.txt$")
    body: str = Field(min_length=1, max_length=16000)


class Action(Input):
    kind: Literal[
        "message",
        "meeting",
        "attend",
        "file",
        "offer",
        "counter",
        "changes",
        "accept",
        "decline",
        "read",
    ]
    text: str = Field(default="", max_length=4000)
    target: int | None = Field(default=None, ge=0)
    meeting: Meeting | None = None
    file: Attachment | None = None
    rights: Literal["organic", "paid30", "paid90", "perpetual"] | None = None
    exclusive: bool | None = None
    sections: list[Section] | None = Field(default=None, max_length=10)

    @model_validator(mode="after")
    def valid(self):
        if (
            (self.kind == "meeting") != bool(self.meeting)
            or (self.kind == "file") != bool(self.file)
            or (self.kind == "message" and not self.text)
            or (self.kind not in ("offer", "counter") and self.sections is not None)
        ):
            raise ValueError("Invalid action")
        return self


class Email(Input):
    recipient: str = Field(
        max_length=254,
        pattern=r"^[a-zA-Z0-9._+%-]+@[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)*\.[a-zA-Z]{2,63}$",
    )
    subject: str = Field(min_length=1, max_length=160, pattern=r"^[^\r\n]+$")
    text: str = Field(min_length=1, max_length=4000)
    attach: bool
    confirmed: bool = Field(strict=True)
    verified: bool = Field(strict=True)

    @model_validator(mode="after")
    def consent(self):
        if not self.confirmed or not self.verified or ".." in self.recipient:
            raise ValueError("Explicit confirmation required")
        return self

    version: int = Field(ge=0)


def transmit(mail, t):
    if not os.getenv("SMTP_HOST"):
        return "mailto"
    msg = EmailMessage()
    msg["From"] = os.environ["SMTP_FROM"]
    msg["To"] = mail.recipient
    msg["Subject"] = mail.subject
    msg.set_content(mail.text)
    if mail.attach:
        msg.add_attachment(
            json.dumps(t["c"]["proposal"], ensure_ascii=False, indent=2).encode(),
            maintype="application",
            subtype="json",
            filename="propunere.json",
        )
    with smtplib.SMTP_SSL(
        os.environ["SMTP_HOST"],
        int(os.getenv("SMTP_PORT", "465")),
        timeout=10,
        context=ssl.create_default_context(),
    ) as client:
        if os.getenv("SMTP_USER"):
            client.login(os.environ["SMTP_USER"], os.environ["SMTP_PASSWORD"])
        client.send_message(msg)
    return "submitted"


class DraftRequest(Input):
    purpose: str = Field(min_length=1, max_length=60)
    tone: str = Field(min_length=1, max_length=30)


class Copy(Input):
    text: str = Field(min_length=1, max_length=4000)


def routes(Brief, generate, demo):
    router = APIRouter(prefix="/api/v1/connect")

    class CampaignBrief(Brief):
        model_config = ConfigDict(
            extra="forbid", str_max_length=4000, str_strip_whitespace=True
        )
        budgetEur: int = Field(gt=0, le=9007199254740991)

    class Start(Input):
        role: Literal["Brand", "Artist", "Festival"]
        brief: CampaignBrief
        momentId: str = Field(max_length=100)
        campaign: str = Field(max_length=150, min_length=1)
        text: str
        sections: list[Section] = Field(min_length=1, max_length=10)
        festival: bool = False
        external: bool = False

        @model_validator(mode="after")
        def valid_campaign(self):
            if self.campaign.startswith("incoming-") or (
                self.festival and self.role != "Brand"
            ):
                raise ValueError("Invalid campaign")
            return self

    if demo:

        class Preview(DraftRequest):
            context: str = Field(max_length=6000)

        @router.post("/preview")
        async def preview(body: Preview):
            return await generate(
                Copy,
                "Redactează doar o ciornă pentru partener, fără confirmări.",
                body.model_dump_json(),
            )

    @router.get("")
    def inbox(user=Depends(identity)):
        with database() as db:
            items = []
            for row in db.execute(
                "SELECT * FROM threads WHERE owner=? OR peer=?", (user, user)
            ):
                t = json.loads(row["data"])
                owner = row["owner"] == user
                if owner or t["log"]:
                    items.append(view(t, owner))
            return items

    @router.post("")
    def start(body: Start, user=Depends(identity)):
        data = body.model_dump(mode="json")
        key = str(uuid.uuid4())
        t = engine(init=dict(data, id=key))
        t["c"]["id"] = body.campaign
        directory = json.loads(os.getenv("CONNECT_DIRECTORY", "{}"))
        if directory.get(t["ownerName"]) != user:
            raise HTTPException(403, "Profil neasociat contului")
        peer = None if body.external else directory.get(t["partner"])
        if not body.external and (not peer or peer == user):
            raise HTTPException(422, "Partener fără cont. Folosește e-mail extern.")
        ref = json.dumps(
            [body.role, body.campaign, body.momentId, t["partner"], body.external]
        )
        with database() as db:
            db.execute(
                "INSERT OR IGNORE INTO threads VALUES(?,?,?,?,?)",
                (key, user, peer, ref, json.dumps(t)),
            )
            return json.loads(
                db.execute(
                    "SELECT data FROM threads WHERE owner=? AND campaign=?", (user, ref)
                ).fetchone()[0]
            )

    @router.post("/{key}/actions")
    def act(key: str, action: Action, user=Depends(identity)):
        with database() as db:
            t, owner = member(db, key, user)
            if action.kind == "read":
                cursor = "read" if owner else "otherRead"
                t[cursor] = max(t[cursor], min(action.target or 0, len(t["log"])))
            else:
                if (
                    not owner
                    and not any(e.get("offer") for e in t["log"])
                    and action.kind == "offer"
                ):
                    # Never attach the other party's private draft by default.
                    if not action.sections:
                        raise HTTPException(422)
                    t["c"]["proposal"]["sections"] = action.model_dump()["sections"]
                t = engine(
                    thread=t,
                    owner=owner,
                    action=action.model_dump(mode="json", exclude_none=True),
                )
            save(db, t)
            return view(t, owner)

    @router.post("/{key}/draft")
    async def draft(key: str, body: DraftRequest, user=Depends(identity)):
        with database() as db:
            t, owner = member(db, key, user)
        return await generate(
            Copy,
            "Scrie doar o ciornă pentru partener. Nu confirma tranzacții sau livrări.",
            json.dumps(
                dict(
                    body.model_dump(),
                    campaign=view(t, owner)["c"],
                    recipient=t["partner" if owner else "ownerName"],
                    recent=[e.get("text") for e in t["log"][-3:]],
                )
            ),
        )

    @router.post("/{key}/email")
    def email(key: str, mail: Email, user=Depends(identity)):
        with database() as db:
            t, owner = member(db, key, user)
            if not owner or not t["external"]:
                raise HTTPException(403)
            if mail.version != len(t["log"]):
                raise HTTPException(409)
            # Check state before making a non-reversible provider call.
            updated = engine(
                thread=t,
                owner=True,
                action={
                    "kind": "email",
                    "text": f"SMTP · {mail.recipient} · {mail.subject}\n{mail.text}",
                },
            )
            try:
                status = transmit(mail, t)
            except (OSError, ValueError, KeyError, smtplib.SMTPException):
                raise HTTPException(502, "Trimitere neconfirmată")
            if status == "submitted":
                updated["external"] = t["external"]
                save(db, updated)
            return {"status": status}

    return router
