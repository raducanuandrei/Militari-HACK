"""Only synthetic sessions and an isolated SQLite volume."""
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from .account_profile import (
    CREATED_AT_CLAIM, PREFIX, invitation_pending, register_listing_invitation, router, signed_up_during_login,
)
from .member_connect import router as directory

PROFILE = {"name": "Studio Nord", "role": "artist", "goal": "Expunere", "category": "Muzică și festivaluri",
           "details": {"rateEur": "1200.50", "portfolio": "Primul concert"}}
INVITATION = PREFIX + "/listing-invitation"
DRAFT_URL = PREFIX + "/listing-draft"
MEMBERS = "/api/v1/partners/connect/members"


class AccountProfileTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.path = Path(temp.name) / "account.sqlite3"
        config = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_OFFERS_DB": str(self.path),
                                        "SYNQ_VERIFIED_PARTNERS": "{}",
                                        "NIBIRU_CONTRACT_ORGANIZATIONS": '{"a":"same","b":"same"}'})
        config.start()
        self.addCleanup(config.stop)
        self.app = FastAPI()
        self.app.include_router(router)
        self.app.include_router(directory)
        self.app.add_middleware(SessionMiddleware, secret_key="test-key")

        @self.app.post("/fixture/{subject}")
        def fixture(subject: str, request: Request):
            request.session["sub"] = subject
            return {}
        self.a, self.b = self.login("a"), self.login("b")
        self.empty = self.a.get(PREFIX).json()
        self.save = {**self.empty, "profile": PROFILE}

    def login(self, subject=None):
        client = TestClient(self.app, base_url="https://testserver", headers={"Origin": "https://testserver"})
        self.addCleanup(client.close)
        if subject:
            client.post("/fixture/" + subject)
        return client

    def test_only_a_trusted_creation_time_during_sign_in_counts_as_signup(self):
        created = {CREATED_AT_CLAIM: "2026-01-01T00:00:00.500Z"}
        start = 1767225600
        self.assertTrue(signed_up_during_login(created, start, start + 5))
        self.assertFalse(signed_up_during_login(created, start + 1, start + 5))
        self.assertFalse(signed_up_during_login(created, start - 1, start))
        self.assertFalse(signed_up_during_login(created, None, start + 5))
        for value in [None, 42, "bad", "2026-01-01T00:00:00"]:
            self.assertFalse(signed_up_during_login({CREATED_AT_CLAIM: value}, start, start + 5))
        self.assertFalse(signed_up_during_login({"first_login": True, "nickname": "New"}, start, start + 5))

    def test_existing_login_without_profile_gets_no_invite_and_cannot_self_register(self):
        self.assertFalse(invitation_pending("a"))
        self.assertEqual(self.a.post(INVITATION, json={}).json(), {"show": False})
        self.assertEqual(self.a.post(INVITATION, json={"new": True}).status_code, 422)
        self.assertFalse(self.path.exists())

    def test_invite_is_consumed_once_across_devices_and_does_not_publish(self):
        register_listing_invitation("a")
        self.assertTrue(invitation_pending("a"))
        self.assertFalse(invitation_pending("b"))
        self.assertEqual(self.b.post(INVITATION, json={}).json(), {"show": False})
        self.assertEqual(self.login().post(INVITATION, json={}).status_code, 401)
        self.assertEqual(self.a.post(INVITATION, json={}, headers={"Origin": "https://other.invalid"}).status_code, 403)
        self.assertTrue(invitation_pending("a"))
        devices = [self.a, self.login("a")]
        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda device: device.post(INVITATION, json={}).json()["show"], devices))
        self.assertCountEqual(results, [True, False])
        register_listing_invitation("a")  # Replayed callback.
        self.assertFalse(invitation_pending("a"))
        self.assertEqual(self.login("a").post(INVITATION, json={}).json(), {"show": False})
        self.assertIsNone(self.a.get("/api/v1/partners/connect/directory").json()["member"])
        self.assertIsNone(self.a.get(PREFIX).json()["profile"])

    def test_partial_draft_is_private_and_never_appears_in_search(self):
        first = self.a.get(DRAFT_URL).json()
        self.assertIsNone(first["draft"])
        draft = {"name": "Private Studio", "role": None, "service": "", "feeCents": None}
        body = {**first, "draft": draft}
        saved = self.a.post(DRAFT_URL, json=body)
        self.assertEqual(saved.status_code, 200)
        self.assertIn("no-store", saved.headers["cache-control"])
        self.assertEqual(self.login("a").get(DRAFT_URL).json(), saved.json())
        self.assertEqual(self.a.post(DRAFT_URL, json=body).status_code, 409)
        self.assertIsNone(self.b.get(DRAFT_URL).json()["draft"])
        self.assertEqual(self.b.post(DRAFT_URL, json=saved.json()).status_code, 409)
        self.assertEqual(self.search("Private Studio"), [])
        self.assertIsNone(self.a.get(PREFIX).json()["profile"])
        self.assertFalse(invitation_pending("a"))
        self.assertEqual(self.login().get(DRAFT_URL).status_code, 401)
        self.assertEqual(self.a.post(DRAFT_URL, json=body, headers={"Origin": "https://other.invalid"}).status_code, 403)
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.assertEqual(self.a.post(DRAFT_URL, json=body).status_code, 403)
        for bad in [{"name": "n" * 71}, {"role": "admin"}, {"service": "x\n"}, {"feeCents": -1},
                    {"feeCents": 10.1}, {"feeCents": True}, {"published": True}]:
            invalid = self.a.post(DRAFT_URL, json={**saved.json(), "draft": {**draft, **bad}})
            self.assertEqual(invalid.status_code, 422)
            self.assertNotIn("Private Studio", invalid.text)

    def search(self, name):
        viewer = self.b.get(PREFIX).json()["viewer"]
        return self.b.post(MEMBERS + "/search", json={"viewer": viewer, "query": name}).json()["members"]

    def test_only_explicit_publication_consumes_reviewed_draft_and_changes_public_data(self):
        member = {"name": "Live Studio", "role": "artist", "service": "Guitar", "feeCents": 0}
        empty = self.a.get(DRAFT_URL).json()
        draft = self.a.post(DRAFT_URL, json={**empty, "draft": member}).json()
        self.assertEqual(self.search("Live Studio"), [])
        publish = {"viewer": empty["viewer"], "revision": None, "member": member, "draftRevision": None}
        self.assertEqual(self.a.post(MEMBERS, json=publish).status_code, 409)
        self.assertEqual(self.a.get(DRAFT_URL).json(), draft)
        listed = self.a.post(MEMBERS, json={**publish, "draftRevision": draft["revision"]}).json()["member"]
        self.assertEqual(self.search("Live Studio"), [listed])
        self.assertEqual(self.a.get(DRAFT_URL).json(), empty)
        copy = self.a.post(DRAFT_URL, json={**empty, "draft": {**member, "name": "Private Version"}}).json()
        self.assertEqual(self.search("Live Studio"), [listed])
        self.assertEqual(self.search("Private Version"), [])
        self.assertEqual(self.a.post(MEMBERS, json={**publish, "revision": listed["revision"],
                                                    "member": None}).status_code, 200)
        self.assertEqual(self.search("Live Studio"), [])
        self.assertEqual(self.a.get(DRAFT_URL).json(), copy)

    def test_isolated_across_accounts_devices_and_publication(self):
        self.assertFalse(self.path.exists())
        response = self.a.post(PREFIX, json=self.save)
        self.assertEqual(response.status_code, 200)
        saved = response.json()
        self.assertEqual(saved["profile"], PROFILE)
        self.assertIn("no-store", response.headers["cache-control"])
        self.assertEqual(self.login("a").get(PREFIX).json(), saved)
        self.assertIsNone(self.b.get(PREFIX).json()["profile"])
        self.assertEqual(self.b.post(PREFIX, json={**saved, "profile": None}).status_code, 409)
        self.assertEqual(self.a.post(PREFIX, json=self.save).status_code, 409)
        self.assertEqual(self.a.get("/api/v1/partners/connect/directory").json()["published"], [])
        self.assertEqual(self.a.post(PREFIX, json={**saved, "profile": None}).json(), self.empty)
        self.assertEqual(self.a.get(PREFIX).json(), self.empty)

    def test_commercial_listing_uses_only_explicit_public_work_and_rate(self):
        private = {**PROFILE, "role": "creator", "details": {
            "rateEur": "990.00", "offerings": "Private pitch", "portfolio": "Confidential project",
        }}
        self.assertEqual(self.a.post(PREFIX, json={**self.save, "profile": private}).status_code, 200)
        name = "UGC Studio Nord"
        card = {"name": name, "role": "creator", "service": "Two UGC clips",
                "feeCents": 34990, "portfolio": "Three product videos for a skincare launch"}
        empty = self.a.get(DRAFT_URL).json()
        draft = self.a.post(DRAFT_URL, json={**empty, "draft": card}).json()
        self.assertEqual(draft["draft"], card)
        self.assertIsNone(self.b.get(DRAFT_URL).json()["draft"])
        self.assertEqual(self.search(name), [])
        publish = {"viewer": empty["viewer"], "revision": None, "draftRevision": draft["revision"], "member": card}
        for invalid in ("x" * 301, "mail x@example.invalid", "www.example.invalid", "line\nbreak"):
            self.assertEqual(self.a.post(MEMBERS, json={**publish, "member": {**card, "portfolio": invalid}}).status_code, 422)
        listed = self.a.post(MEMBERS, json=publish).json()["member"]
        self.assertEqual({key: listed[key] for key in card}, card)
        self.assertEqual(self.search(name), [listed])
        self.assertNotIn("Confidential project", str(self.search(name)))
        self.assertNotEqual(self.search(name)[0]["feeCents"], 99000)
        self.assertEqual(self.a.get(PREFIX).json()["profile"]["details"], private["details"])

        updated = self.a.post(MEMBERS, json={**publish, "revision": listed["revision"], "draftRevision": None,
                                             "member": {**card, "portfolio": "", "feeCents": None}}).json()["member"]
        self.assertEqual(updated["portfolio"], "")
        self.assertIsNone(updated["feeCents"])
        self.assertEqual(self.search(name), [updated])

    def test_rejects_anonymous_demo_wrong_origin_and_non_json(self):
        guest = self.login()
        self.assertEqual(guest.get(PREFIX).status_code, 401)
        self.assertEqual(guest.post(PREFIX, json=self.save).status_code, 401)
        with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
            self.assertEqual(self.a.get(PREFIX).status_code, 403)
            self.assertEqual(self.a.post(PREFIX, json=self.save).status_code, 403)
        self.assertEqual(self.a.post(PREFIX, json=self.save, headers={"Origin": "https://other.invalid"}).status_code, 403)
        self.assertEqual(self.a.post(PREFIX, content="{}").status_code, 415)
        del self.a.headers["origin"]
        self.assertEqual(self.a.post(PREFIX, json=self.save).status_code, 403)
        self.assertFalse(self.path.exists())

    def test_rejects_unknown_fields_and_invalid_values(self):
        for bad in [{"name": " "}, {"name": "🟠" * 36}, {"name": "x\n"}, {"role": "admin"},
                    {"goal": "anything"}, {"category": "sports"}, {"email": "not part of onboarding"},
                    {"details": {"audience": "x" * 141}}, {"details": {"other": "field"}},
                    {"details": {"rateEur": 1500}}, {"details": {"rateEur": "0.001"}}]:
            response = self.a.post(PREFIX, json={**self.save, "profile": {**PROFILE, **bad}})
            self.assertEqual(response.status_code, 422)
            self.assertNotIn("Studio Nord", response.text)
        self.assertFalse(self.path.exists())
        revised = {**PROFILE, "name": " Studio Nord ", "details": {"rateEur": "1200,50", "portfolio": "Primul concert"}}
        self.assertEqual(self.a.post(PREFIX, json={**self.save, "profile": revised}).json()["profile"], PROFILE)

    def test_discovery_preferences_are_private_revisioned_and_independent(self):
        path = PREFIX + "/discovery"
        self.assertEqual(self.login().get(path).status_code, 401)
        empty = self.a.get(path).json()
        self.assertIsNone(empty["preferences"])
        self.assertFalse(self.path.exists())
        prefs = {"role": "festival", "intent": "find_sponsors", "category": "", "city": "București"}
        payload = {**empty, "preferences": prefs}
        self.assertEqual(self.a.post(path, json={**payload, "preferences": {**prefs, "intent": "play_festivals"}}).status_code, 422)
        self.assertEqual(self.a.post(path, json={**payload, "preferences": {**prefs, "city": "Cluj\n"}}).status_code, 422)
        self.assertEqual(self.a.post(path, json=payload, headers={"Origin": "https://other.invalid"}).status_code, 403)

        saved = self.a.post(path, json=payload)
        self.assertEqual(saved.status_code, 200)
        self.assertIn("no-store", saved.headers["cache-control"])
        self.assertEqual(saved.json()["preferences"], prefs)
        self.assertEqual(self.login("a").get(path).json(), saved.json())
        self.assertIsNone(self.b.get(path).json()["preferences"])
        self.assertEqual(self.b.post(path, json=payload).status_code, 409)
        self.assertEqual(self.a.post(path, json=payload).status_code, 409)

        self.assertEqual(self.a.post(PREFIX, json=self.save).json()["profile"], PROFILE)
        self.assertEqual(self.a.get("/api/v1/partners/connect/directory").json()["published"], [])
        self.assertEqual(self.a.post(path, json={**saved.json(), "preferences": None}).json(), empty)
        self.assertEqual(self.a.get(PREFIX).json()["profile"], PROFILE)

    def test_new_goals_save_independently_per_role_and_keep_legacy_preferences(self):
        path = PREFIX + "/discovery"
        prior = self.a.get(path).json()
        for role, intent in (("festival", "build_lineup"), ("festival", "find_headliner"),
                             ("festival", "festival_coproduce"), ("brand", "brand_artist_ambassador"),
                             ("artist", "artist_feature"), ("creator", "creator_festival_booking")):
            proposed = {"role": role, "intent": intent, "category": "", "city": ""}
            saved = self.a.post(path, json={**prior, "preferences": proposed})
            self.assertEqual(saved.status_code, 200)
            self.assertEqual(self.a.get(path).json()["preferences"], proposed)
            prior = saved.json()
        wrong = {"role": "brand", "intent": "find_headliner", "category": "", "city": ""}
        self.assertEqual(self.a.post(path, json={**prior, "preferences": wrong}).status_code, 422)

    def test_dashboard_identity_extras_are_private_and_validated(self):
        details = {**PROFILE["details"], "tags": "urban, muzică", "social": "@studio-nord",
                   "colors": "#7303ef", "audience": "Public 18–34"}
        payload = {**self.save, "profile": {**PROFILE, "details": details}}
        saved = self.a.post(PREFIX, json=payload)
        self.assertEqual(saved.status_code, 200)
        self.assertEqual(self.a.get(PREFIX).json()["profile"]["details"], details)
        self.assertIsNone(self.b.get(PREFIX).json()["profile"])
        self.assertNotIn("studio-nord", self.b.get("/api/v1/partners/connect/directory").text.lower())
        invalid = {**saved.json(), "profile": {**PROFILE, "details": {**details, "colors": "a\u202eb"}}}
        self.assertEqual(self.a.post(PREFIX, json=invalid).status_code, 422)
