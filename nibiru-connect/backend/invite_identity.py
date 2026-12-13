"""Private, opt-in OIDC recipient binding. Store a digest, not a mailbox."""
import hmac
import os
import re
from collections.abc import Mapping

SESSION_KEY = "invite_verified_recipient_v1"
_DOMAIN = b"synq:invite:email:v1:"
_EMAIL = re.compile(r"[A-Za-z0-9._+-]{1,64}@[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*\.[A-Za-z]{2,63}")


def normalize_address(value: str) -> str:
    if (len(value) > 254 or not _EMAIL.fullmatch(value) or value.startswith(".")
            or ".." in value or ".@" in value):
        raise ValueError("Invalid address.")
    local, domain = value.split("@")
    # Don't strip plus tags, fold dots or rewrite the local part.
    return local + "@" + domain.lower()


def _secret() -> bytes | None:
    secret = os.getenv("SYNQ_INVITE_IDENTITY_SECRET", "").strip()
    if len(secret.encode()) < 32 or hmac.compare_digest(secret.encode(), os.getenv("SESSION_SECRET", "").encode()):
        return None
    return secret.encode()


def enabled() -> bool:
    return (os.getenv("SYNQ_INVITE_VERIFIED_IDENTITY") == "1"
            and os.getenv("AUTH_DISABLED", "false").strip().lower() != "true" and _secret() is not None)


def address_digest(address: str) -> str:
    secret = _secret()
    if secret is None:
        raise ValueError("Invitation identity is unconfigured.")
    return hmac.digest(secret, _DOMAIN + normalize_address(address).encode("ascii"), "sha256").hex()


def cooldown_digest(address: str) -> str:
    """Case-insensitive rate key only. Never authorize a claim or rewrite a destination with this."""
    secret = _secret()
    if secret is None:
        raise ValueError("Invitation identity is unconfigured.")
    mailbox = normalize_address(address).lower().encode("ascii")
    return hmac.digest(secret, b"synq:invite:cooldown:v1:" + mailbox, "sha256").hex()


def remember_verified_recipient(session: dict, claims: Mapping) -> None:
    """Consume only verified claims already decoded by the Authlib callback."""
    session.pop(SESSION_KEY, None)
    if not enabled() or claims.get("email_verified") is not True:
        return
    address = claims.get("email")
    if isinstance(address, str):
        try:
            session[SESSION_KEY] = address_digest(address)
        except ValueError:
            pass


def signed_recipient(session: Mapping) -> str | None:
    if not enabled():
        return None
    digest = session.get(SESSION_KEY)
    return digest if isinstance(digest, str) and re.fullmatch(r"[a-f0-9]{64}", digest) else None
