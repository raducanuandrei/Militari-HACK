"""Only synthetic sessions and an isolated SQLite volume."""
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from .account_profile import PREFIX, router
from .member_connect import router as directory

PROFILE = {"name": "Studio Nord", "role": "artist", "goal": "Expunere", "category": "Muzică și festivaluri",
           "details": {"rateEur": "1200.50", "portfolio": "Primul concert"}}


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
