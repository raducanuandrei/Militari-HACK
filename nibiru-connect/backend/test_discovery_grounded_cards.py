"""Contract coverage for structured Google research with mocked interactions."""
from collections import deque
from dataclasses import replace
import json
import os
import unittest
from unittest.mock import patch

import httpx
from fastapi import FastAPI
from fastapi.testclient import TestClient

from . import discovery, discovery_gemini as gemini

WIDGET = '<div><a href="https://www.google.com/search?q=retail" target="_blank">retail</a></div>'
ORIGIN = "https://synq.test"
ROUTE = "/api/v1/partners/research"
TARGET = "Lidl România"
OFFICIAL = "https://www.lidl.ro/parteneriat"
SECOND = "https://news.ro/activarea"
BRIEF = dict(title="not for provider", category="Muzică și festivaluri", goal="Expunere", city="Costinești",
             targetKind="brand", language="ro", requesterRole="brand", market="RO", webResearch=True, structured=True,
             contribution="DO-NOT-SEND", audience="PRIVATE-AUDIENCE", budgetEur=43210)
CARD = {
    "name": TARGET, "identity": "Lidl România este un retailer alimentar prezent în România.",
    "benefitRequester": "Un partener poate ajunge la clienții retailerului printr-o activare comună.",
    "benefitPartner": "Retailerul poate testa un format comun de comunicare.",
    "verificationQuestion": "Care este volumul minim de participare pentru o activare?",
    "criteria": [
        {"key": "audience", "status": "supports", "detail": "Campania publică descrie participarea publicului festivalului."},
        {"key": "delivery", "status": "partial", "detail": "Activarea anterioară confirmă formatul, dar nu calendarul actual."},
        {"key": "precedent", "status": "concern", "detail": "Precedentul public este pentru o activare locală, nu națională."},
    ],
}


def fixture(card=CARD, *, omitted=(), origin=OFFICIAL, other=SECOND):
    text = json.dumps({"candidates": [card]}, ensure_ascii=False)
    annotations = []
    fields = [("identity", card["identity"], origin),
              ("benefitRequester", card["benefitRequester"], origin),
              ("benefitPartner", card["benefitPartner"], other),
              ("verificationQuestion", card["verificationQuestion"], other)]
    fields += [(line["key"], line["detail"], origin if index == 0 else other)
               for index, line in enumerate(card["criteria"])]
    for key, value, url in fields:
        if key in omitted:
            continue
        chunk = json.dumps(value, ensure_ascii=False)
        start = text.index(chunk) + 1
        annotations.append({"type": "url_citation", "url": url, "title": "Public source",
                            "start_index": start, "end_index": start + len(chunk) - 2})
    return {"status": "completed", "steps": [
        {"type": "google_search_result", "result": [{"search_suggestions": WIDGET}]},
        {"type": "model_output", "content": [{"type": "text", "text": text, "annotations": annotations}]},
    ]}


class GroundedCardTests(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_ENABLE_GEMINI": "1",
                         "NIBIRU_GEMINI_MODEL": "gemini-4-hydrogen", "GEMINI_API_KEY": "synthetic-only",
                         "NIBIRU_ENABLE_STRUCTURED_RESEARCH": "1", "NIBIRU_GEMINI_SUBJECTS": "allowed"}, clear=True)
        env.start()
        self.addCleanup(env.stop)
        limits = patch.object(gemini, "_started", deque())
        limits.start()
        self.addCleanup(limits.stop)
        app = FastAPI()
        app.include_router(discovery.router)

        @app.middleware("http")
        async def session(request, call_next):
            request.scope["session"] = {"sub": request.headers.get("x-test")}
            return await call_next(request)

        self.client = TestClient(app, base_url=ORIGIN)
        self.addCleanup(self.client.close)
        self.calls = []

    def result(self, body, **change):
        def receive(request):
            self.calls.append(json.loads(request.content))
            return httpx.Response(200, json=body)

        def client(**kw):
            return httpx.AsyncClient(transport=httpx.MockTransport(receive), **kw)

        async def service(**kw):
            return await gemini.research_web(client_factory=client, **kw)

        with patch.object(discovery, "research_web", new=service):
            return self.client.post(ROUTE, json=BRIEF | change, headers={"x-test": "allowed", "Origin": ORIGIN})

    def test_api_computes_score_from_attributed_criteria_instead_of_prompt_and_keeps_source_card(self):
        response = self.result(fixture())
        self.assertEqual(response.status_code, 200, response.text)
        self.assertIn("no-store", response.headers["cache-control"])
        result = response.json()
        self.assertEqual(result["suggestionsHtml"], WIDGET)
        card, = result["cards"]
        self.assertRegex(card["id"], r"^grounded-[a-f0-9]{16}$")
        self.assertEqual(card["name"], TARGET)
        self.assertEqual(card["targetKind"], "brand")
        self.assertEqual(card["fit"], 65)  # 55 + half of 20 + 0
        self.assertEqual(card["evidenceCoverage"], 100)
        self.assertEqual(card["pros"], [CARD["criteria"][0]["detail"]])
        self.assertEqual(card["cons"], [item["detail"] for item in CARD["criteria"][1:]])
        self.assertEqual(card["report"]["criteria"][0]["sourceUrl"], OFFICIAL)
        self.assertEqual(card["businessContact"], None)
        self.assertEqual(card["portrait"]["url"], "/partner-portraits/brand-lidl-romania.png")
        first = self.calls[-1]
        self.assertEqual(first["response_format"]["mime_type"], "application/json")
        self.assertEqual(first["tools"], [{"type": "google_search"}])
        self.assertFalse(first["store"])
        self.assertNotRegex(json.dumps(first), "DO-NOT-SEND|PRIVATE-AUDIENCE|43210|not for provider")
        # A change in the objective changes the weights, not the underlying evidence.
        self.assertEqual(self.result(fixture(), goal="Clienți noi").json()["cards"][0]["fit"], 63)

    def test_missing_criterion_or_independent_source_does_not_get_a_number(self):
        partial = self.result(fixture(omitted=("delivery", "benefitPartner")), language="en").json()["cards"][0]
        self.assertIsNone(partial["fit"])
        self.assertEqual(partial["evidenceCoverage"], 80)
        self.assertEqual(partial["report"]["benefitPartner"], "Benefit not confirmed in the available sources.")
        from_one_source = self.result(fixture(other=OFFICIAL)).json()["cards"][0]
        self.assertIsNone(from_one_source["fit"])
        self.assertEqual(from_one_source["evidenceCoverage"], 100)
        unattributed = self.result(fixture(omitted=("identity",))).json()
        self.assertEqual(unattributed["cards"], [])
        self.assertEqual(unattributed["sources"], [])
        self.assertIn("Niciun candidat", unattributed["answer"])

    def test_partial_citation_wrong_identity_or_unsafe_claim_is_not_exposed(self):
        body = fixture()
        body["steps"][-1]["content"][0]["annotations"][0]["end_index"] -= 1
        self.assertEqual(self.result(body).json()["cards"], [])
        unrelated = self.result(fixture(), partnerName="Banca Transilvania").json()
        self.assertEqual(unrelated["cards"], [])
        for extra in ({"fit": 99}, {"email": "booking@private.example"}, {"imageUrl": "https://different.ro/x"}):
            result = self.result(fixture(CARD | extra))
            self.assertEqual(result.status_code, 502)
            self.assertNotIn("private.example", result.text)
        private_body = fixture(CARD | {"benefitPartner": "Contact email: private@example.test"})
        self.assertEqual(self.result(private_body).status_code, 502)

    def test_duplicate_json_property_is_rejected(self):
        duplicate = fixture()
        block = duplicate["steps"][-1]["content"][0]
        block["text"] = block["text"].replace('"name":', '"name": "Duplicate", "name":', 1)
        self.assertEqual(self.result(duplicate).status_code, 502)

    def test_photo_requires_reviewed_exact_identity_domain_and_contact_never_exposes_address(self):
        result = self.result(fixture(origin="https://other.ro/retailer")).json()["cards"][0]
        self.assertIsNone(result["portrait"])
        self.assertIsNone(result["businessContact"])
        roster = tuple(replace(row, collaboration_email="partnerships@lidl.ro", allow_collaboration_email=True)
                       if row.name == TARGET else row for row in discovery.CATALOG)
        with patch.object(discovery, "CATALOG", roster), patch.dict(discovery.PROFESSIONAL_PAGES, {
            TARGET: "https://www.lidl.ro/contact",
        }):
            verified = self.result(fixture()).json()["cards"][0]
        self.assertEqual(verified["businessContact"], {"available": True, "sourceUrl": "https://www.lidl.ro/contact"})
        self.assertNotIn("partnerships@lidl.ro", json.dumps(verified))
        international = self.result(fixture(), market="IT").json()["cards"][0]
        self.assertIsNone(international["portrait"])

    def test_feature_flag_model_and_existing_allowlist_remain_effective(self):
        plain = fixture()
        plain["steps"][-1]["content"][0]["text"] = "Precedent documentat."
        for env in ({"NIBIRU_ENABLE_STRUCTURED_RESEARCH": "0"}, {"NIBIRU_GEMINI_MODEL": "gemini-2-model"}):
            with patch.dict(os.environ, env):
                response = self.result(plain)
                self.assertEqual(response.status_code, 200)
                self.assertNotIn("cards", response.json())
                self.assertNotIn("response_format", self.calls[-1])
        with patch.dict(os.environ, {"NIBIRU_GEMINI_SUBJECTS": "different"}):
            self.assertEqual(self.result(fixture()).status_code, 503)
        self.assertEqual(len(self.calls), 2)


if __name__ == "__main__":
    unittest.main()
