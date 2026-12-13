"""Staging invite Gmail checks: fake provider and synthetic sessions only."""
import base64
import os
import secrets
import tempfile
import time
import unittest
from dataclasses import replace
from email import policy
from email.parser import BytesParser
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from . import durable_db, invite_identity, member_connect, private_invites, staging_invite_gmail as mail
from .test_member_deals import TERMS

HOST = "synq-qa-example.vercel.app"
ORIGIN = "https://" + HOST
OPERATOR, GOOGLE_SUB = "auth0|operator", "test-google-sub"
FROM, TO = "mailbox@example.test", "recip+test@example.test"
ENV = {
    "SYNQ_INVITE_MAIL_MODE": "staging-gmail",
    "VERCEL": "1", "VERCEL_ENV": "preview", "VERCEL_TARGET_ENV": "preview",
    "VERCEL_BRANCH_URL": HOST, "VERCEL_PROJECT_PRODUCTION_URL": "synq-live-example.vercel.app",
    "SYNQ_INVITE_GMAIL_PREVIEW_ORIGIN": ORIGIN,
    "SYNQ_INVITE_GMAIL_FROM_SUBJECT": GOOGLE_SUB, "SYNQ_INVITE_GMAIL_OPERATOR_SUBJECT": OPERATOR,
    "SYNQ_INVITE_GMAIL_FROM": FROM, "SYNQ_INVITE_GMAIL_TEST_RECIPIENT": TO,
    "AUTH_DISABLED": "false", "SESSION_SECRET": "offline-test-session-key",
    "SYNQ_INVITE_VERIFIED_IDENTITY": "1", "SYNQ_INVITE_IDENTITY_SECRET": "separate-offline-invitation-identity-secret",
}


class CapturedGmail:
    def __init__(self):
        self.calls = []
        self.status_code = 200
        self.payload = {"id": "synthetic-accept-id"}
        self.failed = False

    def __call__(self, url, **kwargs):
        self.calls.append((url, kwargs))
        if self.failed:
            raise TimeoutError("synthetic transport timeout")
        return self

    def json(self):
        return self.payload

    def message(self):
        raw = self.calls[-1][1]["json"]["raw"]
        return BytesParser(policy=policy.default).parsebytes(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))


class StagingInviteGmailTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        settings = patch.dict(os.environ, {**ENV, "NIBIRU_OFFERS_DB": str(Path(temp.name) / "invitations.sqlite3")}, clear=True)
        settings.start()
        self.addCleanup(settings.stop)
        # Exercise the Vercel Preview gates without an actual Vercel/Turso DB.
        storage = patch.object(durable_db, "remote_config", return_value=None)
        storage.start()
        self.addCleanup(storage.stop)
        self.fake = CapturedGmail()
        self.grant = mail.GmailGrant(GOOGLE_SUB, FROM, True, "fake-grant", time.time() + 120,
                                    frozenset({mail.SEND_SCOPE, "openid", "email"}))
        self.app = FastAPI()
        self.app.include_router(member_connect.router)
        self.app.include_router(mail.build_staging_router(load_grant=lambda: self.grant, post=self.fake))
        self.app.add_middleware(SessionMiddleware, secret_key="signed-fixture-only", https_only=True)

        @self.app.post("/fixture/{subject}")
        def fixture(subject: str, request: Request):
            request.session["sub"] = subject
            invite_identity.remember_verified_recipient(request.session, {
                "email": request.query_params.get("email"), "email_verified": True,
            })
            return {}

        self.owner = self.client(OPERATOR, FROM)
        self.recipient = self.client("auth0|recipient", TO)
        self.other = self.client("auth0|outsider", "outsider@example.test")

    def client(self, subject, address, origin=ORIGIN):
        client = TestClient(self.app, base_url=origin, headers={"Origin": origin})
        self.addCleanup(client.close)
        client.post("/fixture/" + subject, params={"email": address})
        return client

    def draft(self, client=None, recipient=TO, lang="en"):
        client = client or self.owner
        return client.post(private_invites.PREFIX + "/draft", json={
            "viewer": self.viewer(client), "recipient": recipient, "requestId": secrets.token_urlsafe(24),
            "language": lang, "terms": TERMS,
        })

    def confirm(self, key, *, client=None, recipient=TO, confirm=True):
        client = client or self.owner
        return client.post(private_invites.PREFIX + f"/{key}/confirm", json={
            "viewer": self.viewer(client), "recipient": recipient, "confirm": confirm,
        })

    @staticmethod
    def viewer(client):
        return client.get(member_connect.PREFIX + "/directory").json()["viewer"]

    def test_only_approved_preview_actor_payload_and_recipient_reach_provider(self):
        self.assertEqual(self.draft(self.other).status_code, 404)
        self.assertEqual(self.draft(recipient="wrong@example.test").status_code, 403)
        wrong_origin = self.client(OPERATOR, FROM, "https://other-alias.vercel.app")
        self.assertEqual(self.draft(wrong_origin).status_code, 404)
        draft = self.draft(lang="ro").json()
        self.assertTrue(draft["canSend"])
        key = draft["id"]
        self.assertEqual(self.confirm(key, recipient="wrong@example.test").status_code, 403)
        self.assertEqual(self.confirm(key, confirm=False).status_code, 409)
        self.assertEqual(self.confirm(key, client=self.other).status_code, 404)
        self.assertEqual(self.fake.calls, [])
        sent = self.confirm(key).json()
        self.assertEqual(sent["status"], "sent")
        self.assertEqual(self.confirm(key).json(), sent)
        self.assertEqual(len(self.fake.calls), 1)

        endpoint, request = self.fake.calls[0]
        self.assertEqual(endpoint, mail.SEND_URL)
        self.assertEqual(set(request["json"]), {"raw"})
        self.assertEqual(request["headers"], {"Authorization": "Bearer fake-grant"})
        self.assertFalse(request["follow_redirects"])
        message = self.fake.message()
        self.assertEqual(str(message["To"]), TO)
        self.assertEqual(str(message["From"]), FROM)
        self.assertEqual(str(message["Subject"]), "Ai primit o propunere în SYNQ")
        self.assertNotIn("cc", message)
        self.assertNotIn("bcc", message)
        self.assertEqual(message.get_content_type(), "text/plain")
        lines = message.get_content().splitlines()
        self.assertEqual(lines[0], private_invites._copy("ro")["message"])
        self.assertEqual(len(lines), 3)
        self.assertTrue(lines[2].startswith(ORIGIN + "/#invite/"))
        self.assertRegex(lines[2].removeprefix(ORIGIN + "/#invite/"), r"^[A-Za-z0-9_-]{43}$")
        self.assertNotIn("fake-grant", repr(self.grant))

        token = lines[2].rsplit("/", 1)[-1]
        for client, expected in ((self.owner, 404), (self.other, 404), (self.recipient, 200)):
            claim = client.post(private_invites.PREFIX + "/claim", json={
                "viewer": self.viewer(client), "token": token, "confirm": True,
            })
            self.assertEqual(claim.status_code, expected, claim.text)
        self.assertEqual(claim.json()["terms"], TERMS)

    def test_no_production_mode_origin_text_override_or_unverified_grants(self):
        for key, value in (("VERCEL_ENV", "production"), ("VERCEL_TARGET_ENV", "production"),
                           ("SYNQ_INVITE_MAIL_MODE", ""), ("VERCEL_PROJECT_PRODUCTION_URL", HOST),
                           ("SYNQ_INVITE_GMAIL_PREVIEW_ORIGIN", "https://bad.vercel.app")):
            with self.subTest(key=key), patch.dict(os.environ, {key: value}):
                self.assertEqual(self.draft().status_code, 404)
        for changes in ({"subject": "wrong"}, {"address": "wrong@example.test"}, {"address_verified": False},
                        {"scopes": frozenset()}, {"scopes": self.grant.scopes | {"https://mail.google.com/"}},
                        {"expires_at": time.time() - 1}, {"access_token": "header\r\nInjected: yes"}):
            with self.subTest(changes=list(changes)):
                sender = mail._StagingSender(lambda: replace(self.grant, **changes), self.fake)
                self.assertFalse(sender.verified)
        sender = mail._StagingSender(lambda: self.grant, self.fake)
        payload = {"idempotency_key": "i" * 24, "recipient": TO, "url": ORIGIN + "/#invite/" + "a" * 43,
                   **private_invites._copy("en")}
        for changes in ({"url": "https://evil.invalid"}, {"subject": "Not approved"},
                        {"message": "Offer details not approved"}, {"recipient": "wrong@example.test"}):
            self.assertFalse(sender.deliver(**{**payload, **changes}))
        self.assertEqual(self.fake.calls, [])

    def test_network_uncertainty_is_not_retried_or_called_delivered(self):
        self.fake.failed = True
        key = self.draft().json()["id"]
        result = self.confirm(key).json()
        self.assertEqual(result["status"], "unknown")
        self.assertFalse(result["canSend"])
        self.assertEqual(self.confirm(key).json(), result)
        self.assertEqual(len(self.fake.calls), 1)
