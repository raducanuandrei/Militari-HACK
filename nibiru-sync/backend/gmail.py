"""Opt-in, outbound Gmail only. No refresh token, mailbox reads, or automatic sends."""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import re
import secrets
import sqlite3
import time
from dataclasses import dataclass
from email import policy
from email.message import EmailMessage
from pathlib import Path
from threading import RLock
from urllib.parse import urlencode, urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field, StrictBool, ValidationError, field_validator

PREFIX = "/api/v1/partners/gmail"
SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send"
AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
IDENTITY_URL = "https://openidconnect.googleapis.com/v1/userinfo"
SEND_URL = "https://gmail.googleapis.com/gmail/v1/users/me/messages/send"
SESSION_KEY = "nibiru_gmail_sid"
MAX_BODY_BYTES = 16_384
CAPACITY = 512
LEDGER_LIMIT = 12  # Per authenticated app account per 24 hours; one recipient per action.
IDENTIFIER = re.compile(r"[A-Za-z0-9_-]{43}")
EMAIL = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*\.[A-Za-z]{2,63}")
router = APIRouter(prefix=PREFIX)
state_lock = RLock()


@dataclass(frozen=True)
class Config:
    origin: str
    client_id: str
    client_secret: str
    db: str
    ledger_key: str

    @property
    def callback(self) -> str:
        return self.origin + PREFIX + "/callback"


def config() -> Config | None:
    if os.getenv("AUTH_DISABLED", "false").lower() == "true" or os.getenv("NIBIRU_ENABLE_GMAIL") != "1":
        return None
    origin, client_id, secret, db, ledger_key = (os.getenv(name, "").strip() for name in (
        "NIBIRU_GMAIL_ORIGIN", "NIBIRU_GMAIL_CLIENT_ID", "NIBIRU_GMAIL_CLIENT_SECRET", "NIBIRU_GMAIL_DB", "NIBIRU_GMAIL_LEDGER_KEY"
    ))
    if not client_id or not secret or not origin or not db or not Path(db).is_absolute() or len(ledger_key) < 32:
        return None
    try:
        parts = urlsplit(origin)
        if parts.scheme != "https" or not parts.hostname or parts.path or parts.username or parts.password or origin != f"https://{parts.netloc}":
            return None
    except ValueError:
        return None
    return Config(origin, client_id, secret, db, ledger_key)


def response(data: dict, status: int = 200) -> JSONResponse:
    return JSONResponse(data, status, headers={"Cache-Control": "no-store", "Referrer-Policy": "no-referrer"})


def subject(request: Request) -> str:
    identity = request.session.get("sub")
    if not isinstance(identity, str) or not identity:
        raise HTTPException(401, "Conectează-te pentru a folosi Gmail.")
    return identity


def key(request: Request, create: bool = False) -> tuple[str, str] | None:
    owner = subject(request)
    session_id = request.session.get(SESSION_KEY)
    if not isinstance(session_id, str) or not IDENTIFIER.fullmatch(session_id):
        if not create:
            return None
        session_id = secrets.token_urlsafe(32)
        request.session[SESSION_KEY] = session_id
    return owner, session_id


def check_mutation(request: Request) -> Config:
    settings = config()
    if not settings:
        raise HTTPException(503, "Trimiterea prin Gmail nu este configurată.")
    subject(request)
    if request.headers.get("origin") != settings.origin:
        raise HTTPException(403, "Confirmarea trebuie făcută în Nibiru Sync.")
    return settings


@dataclass(frozen=True)
class Pending:
    state: str
    verifier: str
    expires: float
    principal: tuple[str, str]


@dataclass(frozen=True)
class Account:
    gmail_sub: str
    email: str
    token: str
    expires: float


@dataclass(frozen=True)
class Preview:
    id: str
    account: Account
    body: Draft
    expires: float


pending: dict[tuple[str, str], Pending] = {}
exchanges: dict[tuple[str, str], Pending] = {}
accounts: dict[tuple[str, str], Account] = {}
previews: dict[tuple[str, str], Preview] = {}


def prune(now: float) -> None:
    # Called under state_lock. Expired authorization exchanges cannot reconnect.
    for table in (pending, exchanges, accounts, previews):
        for principal in [k for k, item in table.items() if item.expires <= now]:
            del table[principal]


def forget_session(request: Request) -> None:
    owner, sid = request.session.get("sub"), request.session.pop(SESSION_KEY, None)
    if isinstance(owner, str) and isinstance(sid, str):
        principal = (owner, sid)
        with state_lock:
            for table in (pending, exchanges, accounts, previews):
                table.pop(principal, None)


def public_status(principal: tuple[str, str] | None) -> JSONResponse:
    with state_lock:
        prune(time.time())
        account = accounts.get(principal) if principal is not None else None
    return response({"available": True, "connected": bool(account), "email": account.email if account else None})


@router.get("/status")
def status(request: Request):
    settings = config()
    if not settings:
        return response({"available": False, "connected": False, "email": None})
    return public_status(key(request))


@router.post("/connect")
def connect(request: Request):
    settings = check_mutation(request)
    principal = key(request, create=True)
    assert principal
    now = time.time()
    state, verifier = secrets.token_urlsafe(32), secrets.token_urlsafe(48)
    with state_lock:
        prune(now)
        if principal in accounts:
            raise HTTPException(409, "Deconectează contul curent înainte de a alege altul.")
        if principal not in pending and len(pending) + len(exchanges) + len(accounts) >= CAPACITY:
            raise HTTPException(429, "Prea multe conectări. Încearcă mai târziu.")
        exchanges.pop(principal, None)
        pending[principal] = Pending(state, verifier, now + 600, principal)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode("ascii")).digest()).rstrip(b"=").decode()
    url = AUTHORIZE_URL + "?" + urlencode({
        "client_id": settings.client_id, "redirect_uri": settings.callback, "response_type": "code",
        "scope": f"openid email {SEND_SCOPE}", "access_type": "online", "prompt": "select_account",
        "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
    })
    return response({"url": url})


def callback_page(ok: bool) -> HTMLResponse:
    text = "Contul Gmail este conectat. Închide această filă și revino la invitație." if ok else (
        "Gmail nu a fost conectat. Închide această filă și încearcă din invitație.")
    return HTMLResponse("<!doctype html><html lang='ro'><meta charset='utf-8'>"
                        "<meta name='viewport' content='width=device-width, initial-scale=1'>"
                        "<title>Conectare Gmail · Nibiru Sync</title>"
                        f"<main><h1>{text}</h1></main></html>", 200 if ok else 400, headers={
        "Cache-Control": "no-store", "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
        "X-Content-Type-Options": "nosniff",
    })


def client() -> httpx.AsyncClient:
    # Hard-coded HTTPS Google endpoints; redirects disabled and no automatic retries.
    return httpx.AsyncClient(timeout=12, follow_redirects=False)


async def exchange(settings: Config, attempt: Pending, code: str) -> Account:
    async with client() as http:
        result = await http.post(TOKEN_URL, data={
            "client_id": settings.client_id, "client_secret": settings.client_secret,
            "redirect_uri": settings.callback, "grant_type": "authorization_code",
            "code": code, "code_verifier": attempt.verifier,
        })
        result.raise_for_status()
        token = result.json()
        if not isinstance(token, dict) or SEND_SCOPE not in str(token.get("scope", "")).split():
            raise ValueError("Send permission not granted")
        access, lifetime = token.get("access_token"), token.get("expires_in")
        if not isinstance(access, str) or not 1 <= len(access) <= 4096 or not isinstance(lifetime, int) or lifetime < 1:
            raise ValueError("Invalid OAuth token")
        profile = await http.get(IDENTITY_URL, headers={"Authorization": f"Bearer {access}"})
        profile.raise_for_status()
        info = profile.json()
        if not isinstance(info, dict):
            raise ValueError("Invalid profile")
        sub, email = info.get("sub"), info.get("email")
        if not isinstance(sub, str) or not sub or not isinstance(email, str) or not EMAIL.fullmatch(email) or info.get("email_verified") is not True:
            raise ValueError("Unverified Google identity")
        return Account(sub, email, access, time.time() + min(lifetime, 3600))


@router.get("/callback")
async def callback(request: Request):
    settings = config()
    if not settings:
        return callback_page(False)
    principal = key(request)
    states, codes = request.query_params.getlist("state"), request.query_params.getlist("code")
    if principal is None or len(states) != 1 or not IDENTIFIER.fullmatch(states[0]):
        return callback_page(False)
    with state_lock:
        prune(time.time())
        attempt = pending.get(principal)
        if attempt is None or not secrets.compare_digest(states[0], attempt.state):
            return callback_page(False)
        del pending[principal]
        if "error" in request.query_params or len(codes) != 1 or not 1 <= len(codes[0]) <= 2048:
            return callback_page(False)
        exchanges[principal] = attempt
    try:
        account = await exchange(settings, attempt, codes[0])
        with state_lock:
            if exchanges.get(principal) is not attempt or attempt.expires <= time.time():
                return callback_page(False)
            accounts[principal] = account
        return callback_page(True)
    except (httpx.HTTPError, ValueError, TypeError):
        return callback_page(False)
    finally:
        with state_lock:
            if exchanges.get(principal) is attempt:
                del exchanges[principal]


@router.post("/disconnect")
def disconnect(request: Request):
    check_mutation(request)
    forget_session(request)
    return response({"available": True, "connected": False, "email": None})


class Draft(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    recipient: str = Field(max_length=254)
    subject: str = Field(max_length=180)
    body: str = Field(max_length=4000)

    @field_validator("recipient")
    @classmethod
    def check_recipient(cls, value: str) -> str:
        if not EMAIL.fullmatch(value) or len(value.split("@")[0]) > 64 or ".." in value or value.startswith(".") or ".@" in value:
            raise ValueError("A single recipient is required")
        return value

    @field_validator("subject")
    @classmethod
    def check_subject(cls, value: str) -> str:
        if not value.strip() or any(ord(char) < 32 or ord(char) == 127 for char in value):
            raise ValueError("Header controls are invalid")
        return value.strip()

    @field_validator("body")
    @classmethod
    def check_body(cls, value: str) -> str:
        value = value.replace("\r\n", "\n").replace("\r", "\n").strip()
        if not value or any(ord(char) < 32 and char not in "\t\n" for char in value):
            raise ValueError("Invalid message text")
        return value


class Confirmation(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)
    confirmationId: str = Field(pattern=r"^[A-Za-z0-9_-]{43}$")
    confirmed: StrictBool


async def parse_body(request: Request, schema):
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "Datele trebuie să fie în format JSON.")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > MAX_BODY_BYTES:
            raise HTTPException(413, "Mesaj prea lung.")
        raw.extend(chunk)
    try:
        return schema.model_validate_json(raw)
    except ValidationError:
        raise HTTPException(422, "Verifică destinatarul, subiectul și mesajul.") from None


@router.post("/draft")
async def draft(request: Request):
    check_mutation(request)
    principal = key(request)
    if principal is None:
        raise HTTPException(409, "Conectează mai întâi Gmail.")
    body = await parse_body(request, Draft)
    with state_lock:
        prune(time.time())
        account = accounts.get(principal)
        if account is None:
            raise HTTPException(409, "Reconectează Gmail; sesiunea a expirat.")
        preview = Preview(secrets.token_urlsafe(32), account, body, min(account.expires, time.time() + 600))
        previews[principal] = preview
    return response({"confirmationId": preview.id, "from": account.email, **body.model_dump()})


def ledger(db: str) -> sqlite3.Connection:
    # No message content, access tokens, or raw recipient addresses enter this database.
    descriptor = os.open(db, os.O_CREAT | os.O_RDWR | getattr(os, "O_NOFOLLOW", 0), 0o600)
    os.close(descriptor)
    conn = sqlite3.connect(db, timeout=5)
    try:
        conn.execute("""CREATE TABLE IF NOT EXISTS gmail_send (
          digest TEXT PRIMARY KEY, actor TEXT NOT NULL, state TEXT NOT NULL,
          started INTEGER NOT NULL, message_id TEXT
        )""")
        conn.execute("""CREATE TABLE IF NOT EXISTS gmail_attempt (
          actor TEXT NOT NULL, started INTEGER NOT NULL
        )""")
        conn.execute("CREATE INDEX IF NOT EXISTS gmail_attempt_actor_started ON gmail_attempt(actor, started)")
        conn.execute("CREATE INDEX IF NOT EXISTS gmail_attempt_started ON gmail_attempt(started)")
    except sqlite3.Error:
        conn.close()
        raise
    return conn


def digest_for(secret: str, owner: str, account: Account, body: Draft) -> tuple[str, str]:
    signing_key = secret.encode("utf-8")
    actor = hmac.new(signing_key, b"actor:" + owner.encode(), hashlib.sha256).hexdigest()
    data = json.dumps([actor, account.gmail_sub, body.recipient.lower(), body.subject, body.body], ensure_ascii=True)
    return actor, hmac.new(signing_key, b"mail:" + data.encode("ascii"), hashlib.sha256).hexdigest()


def reserve(db: str, actor: str, digest: str) -> tuple[str, str | None]:
    conn = ledger(db)
    try:
        with conn:
            conn.execute("BEGIN IMMEDIATE")
            existing = conn.execute("SELECT state, message_id FROM gmail_send WHERE digest = ?", (digest,)).fetchone()
            if existing and existing[0] != "rejected":
                return existing
            now = int(time.time())
            conn.execute("DELETE FROM gmail_attempt WHERE started <= ?", (now - 86_400,))
            count = conn.execute("SELECT count(*) FROM gmail_attempt WHERE actor = ? AND started > ?", (actor, now - 86_400)).fetchone()[0]
            if count >= LEDGER_LIMIT:
                return "limit", None
            if existing:
                conn.execute("UPDATE gmail_send SET state = 'sending', started = ? WHERE digest = ?", (now, digest))
            else:
                conn.execute("INSERT INTO gmail_send VALUES (?, ?, 'sending', ?, NULL)", (digest, actor, now))
            conn.execute("INSERT INTO gmail_attempt VALUES (?, ?)", (actor, now))
            return "reserved", None
    finally:
        conn.close()


def finish(db: str, digest: str, state: str, message_id: str | None = None) -> None:
    conn = ledger(db)
    try:
        with conn:
            conn.execute("UPDATE gmail_send SET state = ?, message_id = ? WHERE digest = ? AND state = 'sending'", (state, message_id, digest))
    finally:
        conn.close()


def mime(account: Account, draft: Draft) -> str:
    message = EmailMessage(policy=policy.SMTP)
    message["From"] = account.email
    message["To"] = draft.recipient
    message["Subject"] = draft.subject
    message.set_content(draft.body)
    return base64.urlsafe_b64encode(message.as_bytes()).decode("ascii")


@router.post("/send")
async def send(request: Request):
    settings = check_mutation(request)
    principal = key(request)
    confirmation = await parse_body(request, Confirmation)
    if not confirmation.confirmed:
        raise HTTPException(422, "Confirmă explicit mesajul și destinatarul înainte de trimitere.")
    if principal is None:
        return response({"status": "unavailable"}, 409)
    with state_lock:
        prune(time.time())
        preview, account = previews.get(principal), accounts.get(principal)
        if preview is None or account is not preview.account or not secrets.compare_digest(confirmation.confirmationId, preview.id):
            return response({"status": "unavailable"}, 409)
        actor, digest = digest_for(settings.ledger_key, principal[0], preview.account, preview.body)
        try:
            state, message_id = reserve(settings.db, actor, digest)
        except (OSError, sqlite3.Error):
            return response({"status": "unavailable"}, 503)
        if state == "sent":
            return response({"status": "sent", "alreadySent": True, "messageId": message_id})
        if state == "limit":
            return response({"status": "limited"}, 429)
        if state != "reserved":
            return response({"status": "unknown"}, 409)
    # From here, a lost or ambiguous response is not retryable: Gmail has no client idempotency key.
    final_state, message_id = "unknown", None
    try:
        async with client() as http:
            result = await http.post(SEND_URL, headers={"Authorization": f"Bearer {preview.account.token}"},
                                     json={"raw": mime(preview.account, preview.body)})
        if result.status_code in {400, 401, 403, 404, 429}:
            final_state = "rejected"  # A fresh, explicitly approved preview is needed even after a definitive rejection.
            with state_lock:
                if previews.get(principal) is preview:
                    del previews[principal]
                if result.status_code == 401 and accounts.get(principal) is preview.account:
                    del accounts[principal]
        elif result.is_success:
            payload = result.json()
            value = payload.get("id") if isinstance(payload, dict) else None
            if isinstance(value, str) and re.fullmatch(r"[A-Za-z0-9_-]{1,192}", value):
                final_state, message_id = "sent", value
    except (httpx.HTTPError, ValueError):
        pass
    try:
        finish(settings.db, digest, final_state, message_id)
    except (OSError, sqlite3.Error):
        return response({"status": "unknown"}, 502)
    if final_state == "sent":
        return response({"status": "sent", "alreadySent": False, "messageId": message_id})
    if final_state == "rejected":
        return response({"status": "rejected"}, 502)
    return response({"status": "unknown"}, 502)
