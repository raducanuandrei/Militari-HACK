import asyncio
import json
import unittest
from dataclasses import replace
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from backend import discovery_web
from backend.discovery import EventBrief, PUBLIC_CATALOG_PATH, catalog_partners, router
from backend.discovery_catalog import CATALOG


def evidence_line(brand, domain, linked=None, offset=0, stop=0, *, observation=None):
    text = f"{brand} | https://{domain} | "
    observation = observation or "Brandul a susținut un atelier cu public la eveniment."
    citation = json.dumps({
        "start_index": offset + len(text),
        "end_index": offset + (stop or len(text + observation)),
        "url": linked or f"https://{domain}/precedent",
    })
    return f"{text}{observation}<citation>{citation}</citation>"


class DiscoveryCoreTest(unittest.TestCase):
    def test_public_catalog_is_bounded_and_never_exposes_booking_details_or_calls_a_provider(self):
        app = FastAPI()
        app.include_router(router)
        client = TestClient(app, base_url="https://synq.test")
        query = {"category": "Oricare", "targetKind": "brand"}
        entry = replace(CATALOG[0], collaboration_email="staff@example.org", allow_collaboration_email=True)
        with patch("backend.discovery.CATALOG", (entry, *CATALOG[1:])), patch("backend.discovery.discover_web", new_callable=AsyncMock) as live:
            response = client.post(PUBLIC_CATALOG_PATH, json=query)
            self.assertEqual(response.status_code, 200)
            result = response.json()
            rows = result["partners"] + result["reserve"]
            self.assertEqual(result["mode"], "catalog")
            self.assertTrue(rows)
            self.assertLessEqual(len(rows), 10)
            self.assertTrue(all(row["evidence"] and row["approvedCollaborationEmail"] is None and row["contactUrl"] is None for row in rows))
            self.assertNotIn("staff@example.org", response.text)
            self.assertEqual(client.post(PUBLIC_CATALOG_PATH, json={**query, "webResearch": True}).status_code, 422)
            self.assertEqual(client.post(PUBLIC_CATALOG_PATH, json=query, headers={"Origin": "https://other.test"}).status_code, 403)
            live.assert_not_awaited()

    def test_only_a_reviewed_inbox_with_explicit_permission_is_returned(self):
        brief = EventBrief(title="Eveniment", category="Sport și fitness")
        for approved, email, expected in (
            (False, "private@example.org", None),
            (True, None, None),
            (True, "team@example.org\r\nBcc: other@example.org", None),
            (True, "team@example.org", "team@example.org"),
        ):
            entry = replace(CATALOG[0], collaboration_email=email, allow_collaboration_email=approved)
            with patch("backend.discovery.CATALOG", (entry,)):
                self.assertEqual(catalog_partners(brief)[0].approvedCollaborationEmail, expected)

    def test_catalog_is_capped_and_has_reviewed_https_evidence(self):
        for category in (
            "Muzică și festivaluri", "Sport și fitness", "Business și tehnologie",
            "Food & lifestyle", "Cultură și comunitate",
        ):
            choices = catalog_partners(EventBrief(title="Evenimentul nostru", category=category))
            assert len(choices) == 3
            assert len({p.name for p in choices}) == len(choices)
            assert all(p.website.startswith("https://") and p.evidence and p.evidence[0].url.startswith("https://") for p in choices)


    def test_categories_and_ranking_follow_local_context(self):
        base = dict(category="SPORT și fitness", title="Maraton de toamnă", goal="Produse și servicii")
        bucharest = catalog_partners(EventBrief(**base, city="București"))
        timisoara = catalog_partners(EventBrief(**base, city="Timisoara"))
        assert bucharest[0].name == "Decathlon"
        assert timisoara[0].name == "SportGuru"
        assert "precedent în orașul ales" in bucharest[0].rationale.lower()
        assert catalog_partners(EventBrief(title="Maraton", category="Medicină submarină")) == []


    def test_onboarding_city_can_rank_an_unrestricted_industry(self):
        local = catalog_partners(EventBrief(title="SYNQ", category="Oricare", city="București"))
        english = catalog_partners(EventBrief(title="SYNQ", category="Oricare", city="Bucharest"))
        assert len(local) == 3 and local == english
        assert "precedent în orașul ales" in local[0].rationale.lower()

    def test_never_suggests_brief_title_brand_and_form_controls_ranking(self):
        others = catalog_partners(EventBrief(title="Cursa Decathlon", category="Sport și fitness", city="București"))
        assert all(p.name != "Decathlon" for p in others)
        ranking = catalog_partners(EventBrief(
            title="Atelier antreprenori", category="Business și tehnologie", goal="Finanțare", contribution="atelier comunitate"
        ))
        assert ranking[0].name == "Raiffeisen Bank România"
        assert "contribuție" in ranking[0].rationale


    def test_talent_kinds_do_not_cross_into_brand_recommendations(self):
        for kind, niche in (("artist", "Muzică și festivaluri"), ("creator", "Sport și fitness")):
            rows = catalog_partners(EventBrief(title="Evenimentul nostru", category=niche, targetKind=kind))
            assert 1 <= len(rows) <= 3
            assert all(p.targetKind == kind and p.evidence for p in rows)
            assert all("@" not in p.evidence[0].detail for p in rows)
        assert not catalog_partners(EventBrief(title="Cursă", category="Sport și fitness", targetKind="artist"))

    def test_parse_requires_cited_complete_claim_on_related_domain(self):
        assert discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro"))[0]["name"] == "Brand Punct"
        assert discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", "https://news.brandpunct.ro/evenimente"))
        assert not discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", "https://brandpunct.ro.other.com/evenimente"))
        assert not discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", "https://brandpunct.ro@wrong.ro/"))
        assert not discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", stop=40))
        assert not discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", observation="Colaborarea aduce garantat un ROI de 40%."))
        assert not discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", observation="A participat; contactează-l la exemplu@brandpunct.ro."))
        assert not discovery_web._parse(evidence_line("Brand Punct", "brandpunct.ro", observation="Contact personal 0123 456 789 pentru colaborări."))
        assert not discovery_web._parse("Brand fără sursă | https://brandpunct.ro | Compania are campanii pe aceeași nișă.")


    def test_web_client_only_accepts_bounded_sse_and_calls_documented_gateway(self):
        responder = evidence_line("Brand Punct", "brandpunct.ro")
        parts = [responder[:37], responder[37:61], responder[61:]]
        frames = [
            f"data: {json.dumps({'choices': [{'delta': {'content': part}, 'finish_reason': None}]}, ensure_ascii=False)}\n\n"
            for part in parts
        ]
        frames.append("data: [DONE]\n\n")
        recorded = []

        def respond(request):
            recorded.append(request)
            return httpx.Response(200, headers={"content-type": "text/event-stream; charset=utf-8"}, content="".join(frames).encode())

        def client_factory(**kwargs):
            return httpx.AsyncClient(transport=httpx.MockTransport(respond), **kwargs)

        with patch.object(discovery_web, "_started", discovery_web.deque()):
            rows = asyncio.run(discovery_web.discover_web("never-a-real-key", "Sport și fitness", "București", "expunere", client_factory))
        assert len(recorded) == 1
        assert str(recorded[0].url) == discovery_web.API
        assert json.loads(recorded[0].content)["enable_citations"] is True
        assert json.loads(recorded[0].content)["enable_research"] is False
        assert rows[0]["url"] == "https://brandpunct.ro/precedent"


class DiscoveryEndpointTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)

        @app.middleware("http")
        async def fake_session(request: Request, call_next):
            request.scope["session"] = {"sub": "synthetic_subject"} if request.headers.get("x-test") == "user" else {}
            return await call_next(request)

        self.client = TestClient(app)
        self.brief = {
            "category": "Sport și fitness",
            "title": "Synthetic Private Event",
            "city": "București",
            "audience": "secret private audience",
            "goal": "Clienți noi",
            "contribution": "confidential terms",
        }

    def test_api_default_never_calls_web(self):
        with patch("backend.discovery.discover_web", new_callable=AsyncMock) as live:
            out = self.client.post("/api/v1/partners/discover", json=self.brief)
        live.assert_not_awaited()
        self.assertEqual(out.status_code, 200)
        self.assertEqual(out.headers["Cache-Control"], "no-store")
        self.assertEqual(out.json()["mode"], "catalog")
        self.assertEqual(out.json()["partners"][0]["name"], "Decathlon")

    def test_opt_in_and_auth_are_both_required_with_explicit_fallback(self):
        with (
            patch.dict("os.environ", {"NIBIRU_ENABLE_LIVE_RESEARCH": "1", "NIBIRU_BRAVE_ANSWERS_KEY": "test-key"}),
            patch("backend.discovery.discover_web", new_callable=AsyncMock) as live,
        ):
            out = self.client.post("/api/v1/partners/discover", json={**self.brief, "webResearch": True})
        live.assert_not_awaited()
        self.assertEqual(out.json()["mode"], "catalog")
        self.assertIn("nu este activă", out.json()["notice"])

    def test_allowed_web_mode_never_forwards_free_text(self):
        with (
            patch.dict("os.environ", {"NIBIRU_ENABLE_LIVE_RESEARCH": "1", "NIBIRU_BRAVE_ANSWERS_KEY": "test-key"}),
            patch("backend.discovery.discover_web", new_callable=AsyncMock) as live,
        ):
            live.return_value = [{
                "name": "Brand Punct", "website": "https://brandpunct.ro", "url": "https://brandpunct.ro/precedent",
                "observation": "Brandul a documentat un eveniment.",
            }]
            out = self.client.post("/api/v1/partners/discover", headers={"x-test": "user"}, json={**self.brief, "webResearch": True})
        live.assert_awaited_once_with("test-key", "Sport și fitness", "București", "atragere de clienți noi", target_kind="brand")
        self.assertEqual(out.json()["mode"], "web")
        self.assertIn("verifică sursele", out.json()["notice"])
        self.assertEqual(out.json()["partners"][0]["name"], "Brand Punct")

    def test_provider_without_cited_results_falls_back_explicitly(self):
        with (
            patch.dict("os.environ", {"NIBIRU_ENABLE_LIVE_RESEARCH": "1", "NIBIRU_BRAVE_ANSWERS_KEY": "test-key"}),
            patch("backend.discovery.discover_web", new_callable=AsyncMock) as live,
        ):
            live.return_value = []
            out = self.client.post("/api/v1/partners/discover", headers={"x-test": "user"}, json={**self.brief, "webResearch": True})
        self.assertEqual(out.json()["mode"], "catalog")
        self.assertIn("nu a returnat rezultate citabile", out.json()["notice"])

    def test_reject_invalid_contract_inputs(self):
        for changed in (
            {"title": " "}, {"category": 9}, {"contribution": "x" * 501}, {"webResearch": "true"}, {"targetKind": "person"},
        ):
            out = self.client.post("/api/v1/partners/discover", json={**self.brief, **changed})
            self.assertEqual(out.status_code, 422)
