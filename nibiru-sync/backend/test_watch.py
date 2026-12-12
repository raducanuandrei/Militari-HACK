import os
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from .watch import router

BRIEF = {"title":"Festival de probă", "category":"Muzică și festivaluri", "targetKind":"artist"}
PATH = "/api/v1/partners/watch"


class WatchTest(unittest.TestCase):
    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        env = patch.dict(os.environ, {"AUTH_DISABLED":"true", "NIBIRU_WATCH_DB": str(Path(self.tmp.name)/"watch.sqlite3")})
        env.start()
        self.addCleanup(env.stop)
        app = FastAPI()
        app.add_middleware(SessionMiddleware, secret_key="test-key")
        app.include_router(router)
        self.client = TestClient(app)

    def test_new_catalog_option_acknowledge_and_stop(self):
        with patch("backend.watch.catalog_partners", return_value=[SimpleNamespace(name="Partener A")]):
            response = self.client.post(PATH, json=BRIEF)
            eid = response.json()["id"]
            self.assertEqual(self.client.post(PATH,json=BRIEF).json()["id"], eid)
            self.assertEqual(self.client.get(PATH).json()["items"][0]["newPartners"], [])
        with patch("backend.watch.catalog_partners", return_value=[SimpleNamespace(name="Partener B")]):
            self.assertEqual(self.client.get(PATH).json()["items"][0]["newPartners"], ["Partener B"])
            self.assertEqual(self.client.post(f"{PATH}/{eid}/seen").status_code, 200)
            self.assertEqual(self.client.get(PATH).json()["items"][0]["newPartners"], [])
        self.assertEqual(self.client.delete(f"{PATH}/{eid}").status_code, 204)
        self.assertEqual(self.client.get(PATH).json()["items"], [])

    def test_due_followup_no_catalog_and_no_other_browser_access(self):
        from datetime import date
        with patch("backend.watch._today",return_value=date(2026,12,12)), patch("backend.watch.catalog_partners") as catalog:
            response = self.client.post(PATH,json={**BRIEF,"partnerName":"Partener fictiv","followupDate":"2026-12-12"})
            eid = response.json()["id"]
            self.assertTrue(self.client.get(PATH).json()["items"][0]["followupDue"])
            catalog.assert_not_called()
        other = TestClient(self.client.app)
        self.assertEqual(other.get(PATH).json()["items"], [])
        self.assertEqual(other.delete(f"{PATH}/{eid}").status_code, 404)

    def test_writes_same_origin_and_private_fields_rejected(self):
        self.assertEqual(self.client.post(PATH, json=BRIEF,headers={"origin":"https://else.invalid"}).status_code,403)
        self.assertEqual(self.client.post(PATH,json={**BRIEF,"contribution":"secret"}).status_code,422)
        self.assertEqual(self.client.get(PATH).headers["cache-control"],"no-store")

    def test_watch_retains_selections_without_enabling_paid_research(self):
        body = {**BRIEF, "genres": ["Trap", "Drum and bass"], "artistType": "dj"}
        with patch("backend.watch.catalog_partners", return_value=[]) as catalog:
            self.assertEqual(self.client.post(PATH, json=body).status_code, 201)
            self.client.get(PATH)
            saved = catalog.call_args.args[0]
            self.assertEqual(saved.genres, body["genres"])
            self.assertEqual(saved.artistType, "dj")
            self.assertFalse(saved.webResearch)
        for override in ({"genres": ["x"]*9}, {"artistType": "unknown"}, {"webResearch": True}):
            self.assertEqual(self.client.post(PATH, json={**body, **override}).status_code, 422)

    def test_watch_preserves_single_genre_legacy_identity(self):
        old = self.client.post(PATH, json={**BRIEF, "genre": "Pop"})
        new = self.client.post(PATH, json={**BRIEF, "genres": ["Pop"]})
        self.assertEqual(new.json()["id"], old.json()["id"])
