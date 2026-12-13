"""Private invite foundation: only a local test router and captured transport."""
import os
import secrets
import sqlite3
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from threading import Barrier
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from . import invite_identity, member_connect, private_invites as invitations
from .test_member_deals import TERMS

ORIGIN = "https://synq.test"
RECIPIENT = "prospect+booking@example.test"
OTHER = "someone@example.test"


class Capture:
    verified = True
    origin = ORIGIN

    def __init__(self):
        self.messages = []
        self.accepted = True

    def deliver(self, **message):
        self.messages.append(message)
        return self.accepted


class PrivateInviteTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / "invites.sqlite3"
        config = patch.dict(os.environ, {
            "AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.db),
            "SESSION_SECRET": "offline-test-only-secret-40-characters!!",
            "SYNQ_INVITE_VERIFIED_IDENTITY": "1",
            "SYNQ_INVITE_IDENTITY_SECRET": "separate-offline-invitation-identity-secret",
            "SYNQ_VERIFIED_PARTNERS": "{}", "NIBIRU_CONTRACT_ORGANIZATIONS": "{}",
        }, clear=True)
        config.start()
        self.addCleanup(config.stop)
        self.sender = Capture()
        self.app = self.application(self.sender)
        self.owner = self.account("sender", RECIPIENT)
        self.viewer = self.identity(self.owner)
        self.recipient = self.account("right-recipient", RECIPIENT)
        self.other = self.account("other-recipient", OTHER)

    def application(self, sender, **router_options):
        app = FastAPI()
        app.include_router(member_connect.router)
        app.include_router(invitations.build_router(sender=sender, **router_options))
        app.add_middleware(SessionMiddleware, secret_key="test-signing-key", https_only=True)

        @app.post("/fixture/{subject}")
        def fixture(subject: str, request: Request):
            # Synthetic stand-in for a trusted provider callback.
            identity = {k: v for k, v in request.query_params.items() if k == "email"}
            if "verified" in request.query_params:
                identity["email_verified"] = {"true": True, "false": False, "string": "true"}[
                    request.query_params["verified"]
                ]
            request.session["sub"] = subject
            invite_identity.remember_verified_recipient(request.session, identity)
            return {}

        return app

    def account(self, subject=None, address=None, verified="true", *, app=None):
        client = TestClient(app or self.app, base_url=ORIGIN, headers={"Origin": ORIGIN})
        self.addCleanup(client.close)
        if subject:
            claims = {"email": address, "verified": verified} if address else {}
            self.assertEqual(client.post(f"/fixture/{subject}", params=claims).status_code, 200)
        return client

    def identity(self, client):
        return client.get(member_connect.PREFIX + "/directory").json()["viewer"]

    def path(self, suffix):
        return invitations.PREFIX + suffix

    def draft(self, client=None, **changes):
        client = client or self.owner
        return client.post(self.path("/draft"), json={
            "viewer": self.identity(client), "recipient": RECIPIENT,
            "requestId": secrets.token_urlsafe(24), "language": "en", "terms": TERMS,
            **changes,
        })

    def confirm(self, key, *, client=None, address=RECIPIENT, confirm=True):
        client = client or self.owner
        return client.post(self.path(f"/{key}/confirm"), json={
            "viewer": self.identity(client), "recipient": address, "confirm": confirm,
        })

    def claim(self, client, token, *, confirm=True, **extra):
        return client.post(self.path("/claim"), json={
            "viewer": self.identity(client), "token": token, "confirm": confirm, **extra,
        })

    def token(self):
        return self.sender.messages[-1]["url"].rsplit("/", 1)[-1]

    def test_default_router_never_sends_and_unauthenticated_reads_do_not_create_db(self):
        app = self.application(None)
        unsigned = self.account(app=app)
        key = "a" * 24
        self.assertEqual(unsigned.get(self.path(f"/{key}")).status_code, 401)
        self.assertFalse(self.db.exists())
        owner = self.account("another-sender", OTHER, app=app)
        created = self.draft(owner)
        self.assertEqual(created.status_code, 200, created.text)
        invite = created.json()
        self.assertFalse(invite["canSend"])
        self.assertEqual(self.confirm(invite["id"], client=owner).status_code, 503)
        self.assertEqual(self.sender.messages, [])
        self.assertEqual(owner.get(self.path(f"/{invite['id']}")).json(), invite)

    def test_draft_is_owner_scoped_idempotent_and_safe_on_validation_failure(self):
        request_id = secrets.token_urlsafe(24)
        first = self.draft(requestId=request_id)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json(), self.draft(requestId=request_id).json())
        self.assertEqual(self.draft(requestId=request_id, recipient=OTHER).status_code, 409)
        self.assertEqual(self.draft(viewer=self.identity(self.other)).status_code, 409)
        key = first.json()["id"]
        denied = self.other.get(self.path(f"/{key}"))
        self.assertEqual(denied.status_code, 404)
        self.assertIn("no-store", denied.headers["cache-control"])
        self.assertEqual(self.confirm(key, address=OTHER).status_code, 409)
        self.assertEqual(self.confirm(key, confirm=False).status_code, 409)
        invalid = self.draft(recipient="private@example.test\r\nBcc: other@example.test")
        self.assertEqual(invalid.status_code, 422)
        self.assertNotIn("private@", invalid.text)
        origin = self.owner.post(self.path(f"/{key}/confirm"), headers={"Origin": "https://other.test"},
                                 json={"viewer": self.viewer, "recipient": RECIPIENT, "confirm": True})
        self.assertEqual(origin.status_code, 403)
        self.assertEqual(self.sender.messages, [])

    def test_email_only_invites_and_single_verified_claim_does_not_grant_thread_access(self):
        key = self.draft().json()["id"]
        sent = self.confirm(key)
        self.assertEqual(sent.status_code, 200, sent.text)
        self.assertEqual(sent.json()["status"], "sent")
        self.assertEqual(self.confirm(key).json(), sent.json())
        self.assertEqual(len(self.sender.messages), 1)
        message = self.sender.messages[0]
        self.assertEqual(set(message), {"idempotency_key", "recipient", "subject", "message", "url"})
        self.assertEqual(message["recipient"], RECIPIENT)
        self.assertTrue(message["url"].startswith(ORIGIN + "/#invite/"))
        for secret in (*map(str, TERMS.values()), self.viewer):
            if secret:
                self.assertNotIn(secret, message["subject"] + message["message"] + message["url"])
        self.assertNotIn(RECIPIENT, sent.text)
        token = self.token()
        self.assertNotIn(token, sent.text)
        connection = sqlite3.connect(self.db)
        self.addCleanup(connection.close)
        record = repr(connection.execute("SELECT * FROM synq_private_invites").fetchall())
        self.assertNotIn(RECIPIENT, record)
        self.assertNotIn(token, record)
        link = self.path(f"/{key}")
        self.assertEqual(self.recipient.get(link).status_code, 404)
        self.assertEqual(self.claim(self.owner, token).status_code, 404)
        self.assertEqual(self.claim(self.other, token).status_code, 404)
        self.assertEqual(self.claim(self.recipient, token, confirm=False).status_code, 404)
        self.assertEqual(self.claim(self.recipient, token, threadId="b" * 24).status_code, 422)
        with patch.dict(os.environ, {"SYNQ_INVITE_VERIFIED_IDENTITY": "0"}):
            self.assertEqual(self.claim(self.recipient, token).status_code, 404)
        for not_verified in ("false", "string"):
            invalid = self.account(f"unverified-{not_verified}", RECIPIENT, not_verified)
            self.assertEqual(self.claim(invalid, token).status_code, 404)
        reopened = self.account("right-recipient", "prospect+booking@EXAMPLE.TEST")
        claim = self.claim(reopened, token)
        self.assertEqual(claim.status_code, 200, claim.text)
        self.assertEqual(claim.json(), {"id": key, "status": "claimed", "terms": TERMS})
        self.assertEqual(reopened.get(link).json(), claim.json())
        self.assertEqual(self.other.get(link).status_code, 404)
        self.assertEqual(self.claim(reopened, token).status_code, 404)
        duplicate_email = self.account("another-subject", RECIPIENT)
        self.assertEqual(duplicate_email.get(link).status_code, 404)
        self.assertEqual(self.claim(duplicate_email, token).status_code, 404)
        self.assertEqual(reopened.get(member_connect.PREFIX + "/inbox").json()["threads"], [])
        self.assertEqual(reopened.get(member_connect.PREFIX + "/deals/" + key).status_code, 404)

    def test_expiry_and_revocation_invalidate_link(self):
        with patch.object(invitations, "time", return_value=2_000_000_000):
            key = self.draft().json()["id"]
            self.assertEqual(self.confirm(key).status_code, 200)
            first_token = self.token()
        with patch.object(invitations, "time", return_value=2_000_000_000 + invitations.TTL):
            self.assertEqual(self.claim(self.recipient, first_token).status_code, 404)
            self.assertEqual(self.owner.get(self.path(f"/{key}")).json()["status"], "expired")
            key = self.draft().json()["id"]
            self.assertEqual(self.confirm(key).status_code, 200)
            second_token = self.token()
            self.assertEqual(self.owner.post(self.path(f"/{key}/revoke"), json={
                "viewer": self.viewer,
            }).json()["status"], "revoked")
            self.assertEqual(self.claim(self.recipient, second_token).status_code, 404)

    def test_concurrent_send_and_claim_are_at_most_once(self):
        key = self.draft().json()["id"]
        owner_2 = self.account("sender", RECIPIENT)
        with ThreadPoolExecutor(max_workers=2) as pool:
            sent = list(pool.map(lambda client: self.confirm(key, client=client),
                                 [self.owner, owner_2]))
        self.assertEqual([res.status_code for res in sent], [200, 200])
        self.assertEqual(len(self.sender.messages), 1)
        second_claimant = self.account("duplicated-address", RECIPIENT)
        with ThreadPoolExecutor(max_workers=2) as pool:
            claims = list(pool.map(lambda client: self.claim(client, self.token()),
                                   [self.recipient, second_claimant]))
        self.assertCountEqual([res.status_code for res in claims], [200, 404])

    def test_legacy_read_does_not_migrate_and_confirmation_preserves_previous_limit(self):
        clock = 2_000_000_000
        draft_id = "d" * 24
        with sqlite3.connect(self.db) as db:
            db.execute("""CREATE TABLE synq_private_invites (
                id TEXT PRIMARY KEY, owner TEXT NOT NULL, nonce TEXT NOT NULL,
                recipient_digest TEXT NOT NULL, language TEXT NOT NULL, terms TEXT NOT NULL,
                created INTEGER NOT NULL, expires INTEGER NOT NULL, status TEXT NOT NULL,
                claim_digest TEXT UNIQUE, claimant TEXT, reserved INTEGER, UNIQUE(owner, nonce))""")
            for key, status, reserved in [(draft_id, "draft", None), ("s" * 24, "sent", clock - 7200)]:
                db.execute("""INSERT INTO synq_private_invites
                    (id, owner, nonce, recipient_digest, language, terms, created, expires, status, reserved)
                    VALUES (?,?,?,?,?,?,?,?,?,?)""", (key, self.viewer, key, invite_identity.address_digest(RECIPIENT),
                    "en", invitations.Terms(**TERMS).model_dump_json(), clock - 7200, clock + 86400, status, reserved))
        with patch.object(invitations, "time", return_value=clock):
            self.assertFalse(self.owner.get(self.path("/" + draft_id)).json()["canSend"])
            with sqlite3.connect(self.db) as db:
                self.assertNotIn("cooldown_digest", {col[1] for col in db.execute("PRAGMA table_info(synq_private_invites)")})
            self.assertEqual(self.confirm(draft_id).status_code, 429)
            another = self.draft().json()
            self.assertFalse(another["canSend"])
            self.assertEqual(self.sender.messages, [])

    def test_unverified_transport_and_unconfirmed_request_do_not_reserve_or_dispatch(self):
        self.sender.verified = False
        key = self.draft().json()["id"]
        self.assertEqual(self.confirm(key).status_code, 503)
        self.sender.verified = True
        self.assertEqual(self.confirm(key, confirm=False).status_code, 409)
        self.assertEqual(self.sender.messages, [])
        self.assertEqual(self.confirm(key).json()["status"], "sent")
        self.assertEqual(len(self.sender.messages), 1)

    def test_exact_72h_boundary_survives_reopen_new_terms_ids_and_revocation(self):
        start = 2_000_000_000
        boundary = start + 72 * 3600
        timestamp = datetime.fromtimestamp(boundary, timezone.utc).isoformat()
        with patch.object(invitations, "time", return_value=start):
            first = self.draft().json()["id"]
            self.assertEqual(self.confirm(first).json()["status"], "sent")
            self.assertEqual(self.owner.post(self.path(f"/{first}/revoke"), json={
                "viewer": self.viewer,
            }).json()["status"], "revoked")
        # A separate app instance and a new campaign still share the persisted limit.
        second_owner = self.account("sender", RECIPIENT, app=self.application(self.sender))
        with patch.object(invitations, "time", return_value=boundary - 1):
            draft = self.draft(second_owner, language="ro", terms={**TERMS, "service": "New campaign"}).json()
            self.assertFalse(draft["canSend"])
            self.assertEqual(draft["retryAt"], timestamp)
            blocked = self.confirm(draft["id"], client=second_owner)
            self.assertEqual(blocked.status_code, 429)
            self.assertEqual(blocked.headers["retry-after"], "1")
            self.assertIn("no-store", blocked.headers["cache-control"])
            self.assertEqual(blocked.json()["detail"], {"code": "invitation_cooldown", "retryAt": timestamp})
            self.assertNotIn(RECIPIENT, blocked.text)
            self.assertNotIn(first, blocked.text)
        with patch.object(invitations, "time", return_value=boundary):
            detail = second_owner.get(self.path("/" + draft["id"])).json()
            self.assertTrue(detail["canSend"])
            self.assertNotIn("retryAt", detail)
            self.assertEqual(len(self.sender.messages), 1)  # No automatic retry on expiry.
            self.assertEqual(self.confirm(draft["id"], client=second_owner, confirm=False).status_code, 409)
            self.assertEqual(self.confirm(draft["id"], client=second_owner).json()["status"], "sent")
            self.assertEqual(len(self.sender.messages), 2)

    def test_case_insensitive_limit_never_changes_claim_or_delivery_identity(self):
        address = "Prospect+Booking@EXAMPLE.TEST"
        self.assertNotEqual(invite_identity.address_digest(RECIPIENT), invite_identity.address_digest(address))
        self.assertEqual(invite_identity.cooldown_digest(RECIPIENT), invite_identity.cooldown_digest(address))
        self.assertNotEqual(invite_identity.cooldown_digest(RECIPIENT), invite_identity.address_digest(RECIPIENT))
        first = self.draft(recipient=address).json()["id"]
        self.assertEqual(self.confirm(first, address=address).status_code, 200)
        self.assertEqual(self.sender.messages[-1]["recipient"], "Prospect+Booking@example.test")
        self.assertEqual(self.claim(self.recipient, self.token()).status_code, 404)
        verified = self.account("precise-address", address)
        self.assertEqual(self.claim(verified, self.token()).status_code, 200)
        next_key = self.draft().json()["id"]
        self.assertEqual(self.confirm(next_key).status_code, 429)
        self.assertEqual(len(self.sender.messages), 1)

    def test_independent_recipients_and_senders_keep_global_spam_limits(self):
        start = 2_000_000_000
        with patch.object(invitations, "time", return_value=start):
            self.assertEqual(self.confirm(self.draft().json()["id"]).status_code, 200)
            separate = self.draft(recipient=OTHER).json()
            self.assertTrue(separate["canSend"])
            self.assertEqual(self.confirm(separate["id"], address=OTHER).status_code, 200)
            other_sender = self.draft(self.other).json()
            # Do not expose a different sender's cooldown in the response.
            self.assertNotIn("retryAt", other_sender)
            guarded = self.confirm(other_sender["id"], client=self.other)
            self.assertEqual(guarded.status_code, 429)
            self.assertNotIn("retryAt", guarded.text)
        with patch.object(invitations, "time", return_value=start + 3600):
            self.assertEqual(self.confirm(other_sender["id"], client=self.other).status_code, 200)
            self.assertEqual(self.confirm(self.draft().json()["id"]).status_code, 429)
        self.assertEqual(len(self.sender.messages), 3)

    def test_concurrent_distinct_drafts_reserve_one_slot_before_transport(self):
        keys = [self.draft().json()["id"] for _ in range(4)]
        clients = [self.account("sender", RECIPIENT, app=self.application(self.sender)) for _ in keys]
        barrier = Barrier(len(keys))

        def attempt(client, key):
            barrier.wait(timeout=10)
            return self.confirm(key, client=client)

        with ThreadPoolExecutor(max_workers=len(keys)) as pool:
            outcomes = list(pool.map(attempt, clients, keys))
        self.assertCountEqual([r.status_code for r in outcomes], [200, 429, 429, 429])
        self.assertEqual(len(self.sender.messages), 1)
        for key in keys:
            replay = self.confirm(key)
            self.assertEqual(replay.status_code, 200 if key == self.sender.messages[0]["idempotency_key"] else 429)
        self.assertEqual(len(self.sender.messages), 1)

    def test_only_confirmed_non_dispatch_releases_a_slot(self):
        first = self.draft().json()["id"]
        with patch.object(self.sender, "deliver", side_effect=invitations.NotDispatched):
            self.assertEqual(self.confirm(first).json()["status"], "not_sent")
        self.assertEqual(self.confirm(first).json()["status"], "not_sent")
        self.assertEqual(self.sender.messages, [])
        with sqlite3.connect(self.db) as db:
            self.assertEqual(db.execute("SELECT reserved, claim_digest FROM synq_private_invites WHERE id=?",
                                        (first,)).fetchone(), (None, None))
        second = self.draft().json()
        self.assertTrue(second["canSend"])
        self.assertEqual(self.confirm(second["id"]).json()["status"], "sent")
        self.assertEqual(len(self.sender.messages), 1)

    def test_timeout_remains_reserved_for_72h_from_transport_result(self):
        start = 2_000_000_000
        with patch.object(invitations, "time", return_value=start) as clock:
            def slow(**message):
                clock.return_value += 30
                raise TimeoutError()

            key = self.draft().json()["id"]
            with patch.object(self.sender, "deliver", side_effect=slow):
                self.assertEqual(self.confirm(key).json()["status"], "unknown")
            clock.return_value = start + 72 * 3600
            next_key = self.draft().json()["id"]
            blocked = self.confirm(next_key)
            self.assertEqual(blocked.status_code, 429)
            self.assertEqual(blocked.headers["retry-after"], "30")
            clock.return_value += 30
            self.assertEqual(self.confirm(next_key).json()["status"], "sent")

    def test_uncertain_delivery_has_no_automatic_retry(self):
        self.sender.accepted = False
        key = self.draft().json()["id"]
        first = self.confirm(key)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(first.json()["status"], "unknown")
        self.assertEqual(self.confirm(key).json()["status"], "unknown")
        self.assertEqual(len(self.sender.messages), 1)
        self.assertEqual(self.confirm(self.draft().json()["id"]).status_code, 429)


if __name__ == "__main__":
    unittest.main()
