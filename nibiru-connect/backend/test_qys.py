import os
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import FastAPI
from fastapi.testclient import TestClient

from backend import qys

QUERY = {"category": "Oricare", "goal": "Expunere", "targetKind": "artist",
         "requesterRole": "festival", "market": "RO", "language": "ro"}
CHOICES = qys.Choices.model_validate({"items": [{
    "ref": 1, "why": "Un set scurt ar completa programul scenei secundare.",
    "tradeOff": "Onorariul și nevoile de producție rămân de confirmat.",
    "question": "Ce durată și configurație de scenă ar funcționa?"
}]})

class QysTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(qys.router)
        self.client = TestClient(app, base_url="https://synq.test")
        self.addCleanup(self.client.close)
        env = patch.dict(os.environ, {"NIBIRU_ENABLE_QYS": "1", "GEMINI_API_KEY": "fixture-only"})
        env.start()
        self.addCleanup(env.stop)

    def test_bounded_anonymous_qys_uses_only_public_catalog_evidence(self):
        stored = {}
        with patch.object(qys.qys_quota, "get_cached", lambda k: stored.get(k)), patch.object(
            qys.qys_quota, "reserve", return_value=True
        ) as reserve, patch.object(qys.qys_quota, "store_cached", lambda k, v: stored.update({k:v})), patch.object(
            qys, "inference", new_callable=AsyncMock, return_value=CHOICES
        ) as infer:
            result = self.client.post(qys.QYS_PATH, json=QUERY)
            self.assertEqual(result.status_code, 200, result.text)
            report = result.json()
            self.assertEqual(report["suggestionsHtml"], "")
            self.assertEqual(len(report["cards"]), 1)
            self.assertTrue(report["cards"][0]["id"].startswith("grounded-"))
            self.assertTrue(report["sources"][0]["url"].startswith("https://"))
            self.assertNotEqual(report["cards"][0]["cons"], [CHOICES.items[0].tradeOff])
            payload, = infer.call_args.args
            self.assertNotIn("tools", payload)
            self.assertEqual(payload["generationConfig"]["maxOutputTokens"], 2048)
            self.assertEqual(self.client.post(qys.QYS_PATH, json=QUERY).json(), report)
            reserve.assert_called_once()
            infer.assert_awaited_once()

    def test_rejects_bad_origin_or_private_parameters_before_upstream(self):
        with patch.object(qys.qys_quota, "reserve") as reserve, patch.object(qys, "inference", new_callable=AsyncMock) as infer:
            self.assertEqual(self.client.post(qys.QYS_PATH, json=QUERY, headers={"Origin": "https://other.test"}).status_code, 403)
            for additional in ({"name": "Private Name"}, {"city": "Personal Place"}, {"market": "GB"}, {"tools": ["google_search"]}):
                self.assertEqual(self.client.post(qys.QYS_PATH, json={**QUERY, **additional}).status_code, 422)
            reserve.assert_not_called()
            infer.assert_not_awaited()

    def test_exhaustion_or_failed_storage_never_calls_model(self):
        with patch.object(qys.qys_quota, "get_cached", return_value=None), patch.object(
            qys.qys_quota, "reserve", side_effect=[False, qys.qys_quota.QuotaUnavailable()]
        ), patch.object(qys, "inference", new_callable=AsyncMock) as infer:
            self.assertEqual(self.client.post(qys.QYS_PATH, json=QUERY).status_code, 429)
            self.assertEqual(self.client.post(qys.QYS_PATH, json=QUERY).status_code, 503)
            infer.assert_not_awaited()

    def test_disabled_qys_does_not_read_the_ledger(self):
        with patch.dict(os.environ, {"NIBIRU_ENABLE_QYS": "0"}), patch.object(qys.qys_quota, "get_cached") as read:
            self.assertEqual(self.client.get(qys.QYS_STATUS_PATH).json(), {"available": False})
            self.assertEqual(self.client.post(qys.QYS_PATH, json=QUERY).status_code, 503)
            read.assert_not_called()
