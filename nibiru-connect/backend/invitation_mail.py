"""Opt-in pilot: server-owned sender and explicitly approved catalog recipients."""
import json
import os
import re

import httpx
from fastapi import Request

from . import invite_identity, private_invites
from .discovery import CATALOG, _id

CATALOG_IDS = frozenset(_id(row.target_kind, row.name) for row in CATALOG)


def catalog_recipient(request: Request, key: str) -> str | None:
    if key not in CATALOG_IDS:
        return None
    operator = os.getenv("SYNQ_INVITE_OPERATOR_SUBJECT", "")
    if not operator or request.session.get("sub") != operator:
        return None
    try:
        approved = json.loads(os.getenv("SYNQ_INVITE_APPROVED_RECIPIENTS", "{}"))
        address = approved.get(key) if isinstance(approved, dict) else None
        return invite_identity.normalize_address(address) if isinstance(address, str) else None
    except ValueError:
        return None


class ResendSender:
    @property
    def origin(self):
        return os.getenv("SYNQ_INVITE_ORIGIN", "")

    @property
    def verified(self):
        if os.getenv("SYNQ_INVITE_MAIL_MODE") != "resend-pilot":
            return False
        key = os.getenv("SYNQ_INVITE_RESEND_KEY", "")
        try:
            sender = invite_identity.normalize_address(os.getenv("SYNQ_INVITE_FROM", ""))
        except ValueError:
            return False
        return bool(re.fullmatch(r"re_[A-Za-z0-9_-]+", key) and not sender.endswith("@resend.dev") and
                    re.fullmatch(r"https://[a-z0-9]+(?:[.-][a-z0-9]+)+", self.origin))

    def deliver(self, *, idempotency_key, recipient, subject, message, url):
        if not self.verified or not re.fullmatch(re.escape(self.origin) + r"/#invite/[A-Za-z0-9_-]{43}", url):
            raise private_invites.NotDispatched()
        with httpx.Client(timeout=8, follow_redirects=False, trust_env=False) as client:
            response = client.post("https://api.resend.com/emails", headers={
                "Authorization": "Bearer " + os.environ["SYNQ_INVITE_RESEND_KEY"],
                "Idempotency-Key": "synq-invite/" + idempotency_key,
            }, json={
                "from": "SYNQ <" + os.environ["SYNQ_INVITE_FROM"] + ">",
                "to": [recipient], "subject": subject,
                "text": message + "\n\n" + url,
            })
        if response.status_code in (400, 401, 403, 422):
            raise private_invites.NotDispatched()
        if not response.is_success:
            return False
        result = response.json()
        return isinstance(result, dict) and isinstance(result.get("id"), str) and bool(result["id"])


router = private_invites.build_router(sender=ResendSender(), catalog_recipient=catalog_recipient)
