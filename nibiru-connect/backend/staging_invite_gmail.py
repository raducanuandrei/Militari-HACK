"""Unmounted one-recipient Gmail transport for a protected SYNQ Preview."""
from __future__ import annotations

import base64
import hashlib
import math
import os
import re
import time
from collections.abc import Callable, Mapping
from dataclasses import dataclass
from email import policy
from email.message import EmailMessage
from typing import Protocol

from fastapi import APIRouter, Depends, HTTPException, Request

from . import invite_identity, private_invites
from .gmail import SEND_SCOPE, SEND_URL

_PREVIEW_HOST = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app")
_ID = re.compile(r"[A-Za-z0-9_-]{20,64}")
_GOOGLE_SUB = re.compile(r"[A-Za-z0-9_-]{1,128}")
_AUTH0_SUB = re.compile(r"[A-Za-z0-9_.|:@-]{1,512}")
_TOKEN = re.compile(r"[A-Za-z0-9_.~+/=-]{1,4096}")
_SCOPES = frozenset({SEND_SCOPE, "openid", "email", "https://www.googleapis.com/auth/userinfo.email"})


@dataclass(frozen=True, repr=False)
class GmailGrant:
    """Only construct from server-verified Google email, subject and OAuth grants."""

    subject: str
    address: str
    address_verified: bool
    access_token: str
    expires_at: float
    scopes: frozenset[str]


class ProviderResponse(Protocol):
    status_code: int

    def json(self) -> object: ...


class PostWithoutRetry(Protocol):
    # Caller must inject a transport with redirects and retries disabled.
    def __call__(self, url: str, *, headers: Mapping[str, str], json: Mapping[str, str],
                 timeout: float, follow_redirects: bool) -> ProviderResponse: ...


@dataclass(frozen=True, repr=False)
class _Settings:
    origin: str
    from_address: str
    google_subject: str
    operator_subject: str
    recipient: str


def _settings() -> _Settings | None:
    if (os.getenv("SYNQ_INVITE_MAIL_MODE") != "staging-gmail"
            or os.getenv("VERCEL") != "1" or os.getenv("VERCEL_ENV") != "preview"
            or os.getenv("VERCEL_TARGET_ENV") != "preview" or not invite_identity.enabled()):
        return None
    host = os.getenv("VERCEL_BRANCH_URL", "")
    production_host = os.getenv("VERCEL_PROJECT_PRODUCTION_URL", "").lower()
    origin = os.getenv("SYNQ_INVITE_GMAIL_PREVIEW_ORIGIN", "")
    if (not _PREVIEW_HOST.fullmatch(host) or not production_host or host == production_host
            or origin != "https://" + host):
        return None
    google_subject = os.getenv("SYNQ_INVITE_GMAIL_FROM_SUBJECT", "")
    operator_subject = os.getenv("SYNQ_INVITE_GMAIL_OPERATOR_SUBJECT", "")
    if not _GOOGLE_SUB.fullmatch(google_subject) or not _AUTH0_SUB.fullmatch(operator_subject):
        return None
    try:
        from_address = invite_identity.normalize_address(os.getenv("SYNQ_INVITE_GMAIL_FROM", ""))
        recipient = invite_identity.normalize_address(os.getenv("SYNQ_INVITE_GMAIL_TEST_RECIPIENT", ""))
    except ValueError:
        return None
    return _Settings(origin, from_address, google_subject, operator_subject, recipient)


def _fresh_grant(grant: GmailGrant | None, settings: _Settings) -> GmailGrant | None:
    if not isinstance(grant, GmailGrant) or grant.address_verified is not True:
        return None
    try:
        if (type(grant.expires_at) not in (int, float) or not math.isfinite(grant.expires_at)
                or not time.time() < grant.expires_at <= time.time() + 3600
                or grant.subject != settings.google_subject
                or invite_identity.normalize_address(grant.address) != settings.from_address
                or not isinstance(grant.scopes, frozenset) or SEND_SCOPE not in grant.scopes
                or not grant.scopes <= _SCOPES or not _TOKEN.fullmatch(grant.access_token)):
            return None
    except (TypeError, ValueError, OverflowError):
        return None
    return grant


class _StagingSender:
    def __init__(self, load_grant: Callable[[], GmailGrant | None], post: PostWithoutRetry):
        self._load_grant = load_grant
        self._post = post

    @property
    def origin(self) -> str:
        settings = _settings()
        return settings.origin if settings else ""

    @property
    def verified(self) -> bool:
        settings = _settings()
        if settings is None:
            return False
        try:
            # The loader reads an existing verified short-lived grant; never refreshes here.
            return _fresh_grant(self._load_grant(), settings) is not None
        except Exception:
            return False

    def deliver(self, *, idempotency_key: str, recipient: str, subject: str,
                message: str, url: str) -> bool:
        settings = _settings()
        if settings is None:
            return False
        try:
            # Permit only the exact copy and the staged recipient approved for this test.
            if (invite_identity.normalize_address(recipient) != settings.recipient
                    or not _ID.fullmatch(idempotency_key)
                    or not re.fullmatch(re.escape(settings.origin) + r"/#invite/[A-Za-z0-9_-]{43}", url)
                    or {"subject": subject, "message": message} not in [private_invites._copy(lang) for lang in ("ro", "en")]):
                return False
            grant = _fresh_grant(self._load_grant(), settings)
            if grant is None:
                return False
            mime = EmailMessage(policy=policy.SMTP)
            mime["From"], mime["To"], mime["Subject"] = settings.from_address, settings.recipient, subject
            opaque = hashlib.sha256(idempotency_key.encode()).hexdigest()[:32]
            mime["Message-ID"] = f"<invite-{opaque}@{settings.origin.removeprefix('https://')}>"
            mime.set_content(message + "\n\n" + url + "\n", charset="utf-8")
            raw = base64.urlsafe_b64encode(mime.as_bytes()).decode("ascii").rstrip("=")
            response = self._post(
                SEND_URL, headers={"Authorization": f"Bearer {grant.access_token}"},
                json={"raw": raw}, timeout=8.0, follow_redirects=False,
            )
            if response.status_code != 200:
                return False
            payload = response.json()
            return isinstance(payload, dict) and isinstance(payload.get("id"), str) and bool(payload["id"])
        except Exception:
            # Gmail has no client idempotency guarantee: a timeout is unknown, not retryable.
            # Never log bearer tokens, recipients, claim URLs or provider response bodies.
            return False


def build_staging_router(*, load_grant: Callable[[], GmailGrant | None], post: PostWithoutRetry) -> APIRouter:
    """Explicit staging installation point. No default grant loader or network client."""

    sender = _StagingSender(load_grant, post)

    async def guard(request: Request):
        settings = _settings()
        if settings is None or str(request.base_url).rstrip("/") != settings.origin:
            raise HTTPException(404, "Invitation unavailable.")
        if request.method == "POST" and request.url.path != private_invites.PREFIX + "/claim":
            # Only the approved authenticated test operator can draft, revoke or confirm.
            if request.session.get("sub") != settings.operator_subject:
                raise HTTPException(404, "Invitation unavailable.")
            if request.url.path.endswith("/confirm") or request.url.path.endswith("/draft"):
                try:
                    data = await request.json()
                    address = invite_identity.normalize_address(data["recipient"])
                except (KeyError, TypeError, ValueError):
                    raise HTTPException(422, "Test recipient required.") from None
                if address != settings.recipient:
                    raise HTTPException(403, "Use the approved test recipient.")

    staging = APIRouter()
    staging.include_router(private_invites.build_router(sender=sender), dependencies=[Depends(guard)])
    return staging
