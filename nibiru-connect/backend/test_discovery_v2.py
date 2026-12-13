"""Contract checks for the catalog and private research. HTTP is fully synthetic."""
import asyncio
from collections import deque
from copy import deepcopy
import json
import os
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.testclient import TestClient

from backend import discovery_gemini as gemini
from backend.discovery import EventBrief, catalog_partners, router
from backend.discovery_catalog import CATALOG

DISCOVER = "/api/v1/partners/discover"
RESEARCH = "/api/v1/partners/research"
BRIEF = dict(title="Beach, Please!", city="Costinești", targetKind="artist", genre="Trap",
             category="Muzică și festivaluri", budgetEur=43210, eventDate="2027-07-14",
             audience="private_audience hip-hop", contribution="private_deal", goal="Expunere")
WIDGET = '<style>.chip {display:flex}</style><div class="chip"><a href="https://www.google.com/search?q=event" target="_blank">event</a></div>'
REPLY = {
    "status": "completed", "steps": [
        {"type": "thought", "summary": [{"type": "text", "text": "never-display"}]},
        {"type": "google_search_result", "result": [{"search_suggestions": WIDGET}]},
        {"type": "model_output", "content": [
            {"type": "text", "text": "  Precedent\n", "annotations": [
                {"type": "url_citation", "title": "Public source", "url": "https://source.ro/event",
                 "start_index": 2, "end_index": 11},
            ]},
            {"type": "text", "text": "De confirmat."},
        ]},
    ]
}


class DiscoveryV2Test(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(router)

        @app.middleware("http")
        async def fake_session(request: Request, call_next):
            request.scope["session"] = {"sub": "u1"} if request.headers.get("x-test") == "user" else {}
            return await call_next(request)

        self.client = TestClient(app)
        self.auth = {"x-test": "user"}
        self.env = patch.dict(os.environ, {"AUTH_DISABLED": "false", "NIBIRU_ENABLE_GEMINI": "1",
                                           "GEMINI_API_KEY": "synthetic", "NIBIRU_GEMINI_SUBJECTS": "u1,u2"})
        self.env.start()
        self.addCleanup(self.env.stop)
        limits = patch.object(gemini, "_started", deque())
        limits.start()
        self.addCleanup(limits.stop)

    def test_explicit_filters_and_reserved_options(self):
        with patch("backend.discovery.research_web", new_callable=AsyncMock) as live:
            out = self.client.post(DISCOVER, json=BRIEF)
            pool = out.json()["partners"] + out.json()["reserve"]
            self.assertEqual(len(out.json()["partners"]), 5)
            self.assertEqual(len(pool), 10)
            self.assertTrue(out.json()["hasMore"])
            last = self.client.post(DISCOVER, json={**BRIEF, "excludeIds": [p["id"] for p in pool]}).json()
            self.assertFalse(last["hasMore"])
            self.assertEqual(last["reserve"], [])
            self.assertEqual(len(last["partners"]), 3)
            self.assertFalse({p["id"] for p in last["partners"]} & {p["id"] for p in pool})
            self.assertEqual(len(pool), len({p["id"] for p in pool}))
            self.assertTrue(all(p["targetKind"] == "artist" for p in pool))
            self.assertTrue(all(0 <= p["fit"] <= 100 and 0 <= p["risk"] <= 100 and p["costEur"] is None for p in pool))
            mgk = next(p for p in pool[:5] if p["id"] == "artist-mgk666")
            self.assertEqual(mgk["contactUrl"], "https://www.mgk666.ro/")
            self.assertIsNone(mgk["imageUrl"])
            self.assertIn("14.07.2027", " ".join(mgk["cons"]))
            self.assertIn("43 210", " ".join(mgk["cons"]))
            self.assertIn("Costinești", mgk["evidence"][0]["title"])
            refill = self.client.post(DISCOVER, json={**BRIEF, "excludeNames": [p["name"].upper() for p in pool[:2]],
                                                       "excludeIds": [p["id"] for p in pool[2:5]]})
            self.assertEqual(refill.json()["partners"], pool[5:10])
            live.assert_not_awaited()

    def test_genre_changes_ranking_and_marks_absent_evidence(self):
        top = catalog_partners(EventBrief(**{**BRIEF, "genre": "Dance", "city": "", "audience": "",
                                              "artistType": "solo"}), limit=12)
        self.assertEqual(top[0].name, "INNA")
        self.assertEqual(top[0].imageUrl, "/partner-portraits/artist-inna.jpg")
        self.assertIn("nu este documentat", " ".join(top[-1].cons))
        self.assertIsNone(next(p for p in top if p.name == "Bvcovia").contactUrl)

    def test_rationale_states_a_documented_candidate_specific_precedent(self):
        partners = catalog_partners(EventBrief(title="Festival local", category="Muzică",
                                               targetKind="brand", goal="Expunere"), limit=11)
        aqua = next(p for p in partners if p.name == "AQUA Carpatica")
        orange = next(p for p in partners if p.name == "Orange România")
        self.assertIn("activări de hidratare", aqua.rationale)
        self.assertIn("5G", orange.rationale)
        self.assertIn("expunere", " ".join(aqua.pros))
        self.assertIsNone(aqua.costEur)

    def test_brand_interests_filter_by_real_catalog_sectors(self):
        def read(**filters):
            brief = EventBrief(title="Festival local", category="Muzică", targetKind="brand", **filters)
            return catalog_partners(brief, limit=15)
        self.assertEqual([p.name for p in read(genres=["Hidratare", "hidratare", "Trap"])], ["AQUA Carpatica"])
        combined = read(genres=["Telecom", "Retail alimentar"])
        self.assertEqual({p.name for p in combined}, {"Orange România", "Lidl România", "Mega Image"})
        lidl = next(p for p in combined if p.name == "Lidl România")
        self.assertIn("Interes comun: Retail alimentar.", lidl.pros)
        self.assertEqual(lidl.imageUrl, "/partner-portraits/brand-lidl-romania.png")
        self.assertEqual(read(genres=["Trap"]), read())

    def test_never_pads_or_duplicates_names(self):
        with patch("backend.discovery.CATALOG", CATALOG + CATALOG):
            choices = catalog_partners(EventBrief(**BRIEF), limit=50)
            self.assertEqual(len(choices), len({p.name for p in choices}))
            response = self.client.post(DISCOVER, json={**BRIEF, "excludeIds": [p.id for p in choices]})
            self.assertEqual(response.json()["partners"], [])
            self.assertEqual(response.json()["reserve"], [])
            self.assertFalse(response.json()["hasMore"])

    def test_rejects_bad_fields(self):
        for changed in (
            {"budgetEur": True}, {"budgetEur": -1}, {"budgetEur": 10_000_001}, {"eventDate": 123},
            {"eventDate": "2027-02-29"}, {"genre": "x"*101}, {"excludeNames": [1]}, {"excludeIds": ["x"]*101},
            {"genres": ["a"] * 9}, {"genres": ["a" * 61]}, {"genres": [" "]}, {"artistType": "unverified"},
        ):
            self.assertEqual(self.client.post(DISCOVER, json={**BRIEF, **changed}).status_code, 422)

    def test_multi_genre_any_match_deduplicates_without_score_inflation(self):
        def read(**filters):
            response = self.client.post(DISCOVER, json={**BRIEF, **filters}).json()
            return {p["name"]: p for p in response["partners"] + response["reserve"]}
        mixed = read(genres=["Trap", "trap", "Dance"], artistType="solo")
        self.assertEqual(mixed["MGK666"]["fit"], read(artistType="solo")["MGK666"]["fit"])
        self.assertEqual(mixed["INNA"]["fit"], read(genre="Dance", artistType="solo")["INNA"]["fit"])
        self.assertIn("Gen sau format comun: Trap.", mixed["MGK666"]["pros"])
        self.assertIn("Gen sau format comun: Dance.", mixed["INNA"]["pros"])
        self.assertTrue(all(p["artistType"] == "solo" for p in mixed.values()))
        self.assertEqual(read(genres=["hiphop"]), read(genre="Hip-hop"))
        self.assertNotIn("Trap", " ".join(read(genres=["Pop"], artistType="solo")["MGK666"]["pros"]))

    def test_artist_types_are_hard_constraints_not_a_hidden_fallback(self):
        for kind, niche, expected in (
            ("dj", "Muzică", {"Manuel Riva", "DJ Project"}),
            ("band", "Muzică", {"Subcarpați", "byron"}),
            ("comedian", "Cultură", {"Cătălin Bordea"}),
            ("comedian", "Sport", set()),
        ):
            response = self.client.post(DISCOVER, json={**BRIEF, "artistType": kind, "category": niche}).json()
            pool = response["partners"] + response["reserve"]
            self.assertEqual({p["name"] for p in pool}, expected)
            self.assertTrue(all(p["artistType"] == kind for p in pool))
        brand = {**BRIEF, "targetKind": "brand"}
        self.assertEqual(self.client.post(DISCOVER, json=brand).json(),
                         self.client.post(DISCOVER, json={**brand, "artistType": "band"}).json())

    def test_nonlegacy_filters_do_not_trigger_fallback_brave_search(self):
        with patch("backend.discovery.discover_web", new_callable=AsyncMock) as live:
            out = self.client.post(DISCOVER, json={**BRIEF, "artistType": "dj", "webResearch": True}, headers=self.auth)
            self.assertEqual(out.json()["mode"], "catalog")
            self.assertTrue(all(p["artistType"] == "dj" for p in out.json()["partners"]))
            live.assert_not_awaited()

    def test_portraits_are_attributed_local_matches_only(self):
        from pathlib import Path
        from backend.discovery_catalog import PORTRAITS
        root = Path(__file__).resolve().parents[1] / "apps" / "web" / "public"
        credits = (root / "partner-portraits" / "credits.html").read_text(encoding="utf-8")
        rows = [p for kind in ("artist", "brand", "creator")
                for niche in ("Muzică", "Sport", "Business", "Food", "Cultură")
                for p in catalog_partners(EventBrief(title="Evenimentul nostru", category=niche,
                                                     targetKind=kind), limit=100)]
        self.assertEqual({p.name for p in rows if p.imageUrl}, set(PORTRAITS))
        for p in rows:
            if p.imageUrl:
                self.assertIn(p.imageUrl, {f"/partner-portraits/{p.id}.jpg", f"/partner-portraits/{p.id}.png"})
                self.assertTrue((root / p.imageUrl[1:]).is_file())
                self.assertIn(p.id, credits)


    def test_only_canonical_multi_genres_and_type_sent_for_one_batch(self):
        with patch("backend.discovery.research_web", new_callable=AsyncMock, return_value=gemini._decode(REPLY)) as call:
            response = self.client.post(RESEARCH, json={
                **BRIEF, "genres": ["dnb", "Drum and bass", "house", "unknown", "electronică"],
                "artistType": "dj", "webResearch": True,
            }, headers=self.auth)
            self.assertEqual(response.status_code, 200)
            call.assert_awaited_once_with(subject="u1", kind="artist", niche="Muzică și festivaluri", city="Costinești",
                                          country="România", goal="expunere", genre="Drum and bass, House, Electronică",
                                          partner="", artist_type="DJ", language="ro", requester_role=None)
            text = gemini._prompt("artist", "Muzică", "Costinești", "expunere", "Drum and bass, House", "", "DJ")
            self.assertIn("tipul: DJ", text)
            self.assertIn("Drum and bass, House", text)
            self.assertNotIn("private_", text)

    def test_web_research_market_is_not_the_event_city_and_sends_only_public_fields(self):
        with patch("backend.discovery.research_web", new_callable=AsyncMock, return_value=gemini._decode(REPLY)) as call:
            response = self.client.post(RESEARCH, json={
                **BRIEF, "market": "IT", "genres": ["Rock", "private"], "webResearch": True,
            }, headers=self.auth)
            self.assertEqual(response.status_code, 200)
            call.assert_awaited_once_with(subject="u1", kind="artist", niche="Muzică și festivaluri", city="Costinești",
                                          country="Italia", goal="expunere", genre="Rock", partner="", artist_type="",
                                          language="ro", requester_role=None)
            body = response.json()
            self.assertEqual(body["suggestionsHtml"], WIDGET)
            self.assertNotIn("partners", body)
            text = gemini._prompt("artist", "Muzică", "Costinești", "expunere", "Rock", "", country="Italia")
            self.assertIn("Italia", text)
            self.assertIn("Costinești", text)
            self.assertNotIn("România", text)

    def test_requires_explicit_same_origin_authenticated_non_demo_user(self):
        live_brief = {**BRIEF, "webResearch": True}
        with patch("backend.discovery.research_web", new_callable=AsyncMock) as call:
            for body, headers, code in (
                (live_brief, {}, 401), (BRIEF, self.auth, 422),
                (live_brief, {**self.auth, "origin": "https://foreign.example"}, 403),
                (live_brief, {**self.auth, "sec-fetch-site": "cross-site"}, 403),
                ({**live_brief, "partnerName": "unknown"}, self.auth, 422),
                ({**live_brief, "partnerName": "Selly"}, self.auth, 422),
            ):
                self.assertEqual(self.client.post(RESEARCH, json=body, headers=headers).status_code, code)
            with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
                self.assertEqual(self.client.post(RESEARCH, json=live_brief, headers=self.auth).status_code, 401)
            call.assert_not_awaited()

    def test_closed_if_no_approval_key_or_explicit_enable(self):
        for key in ("NIBIRU_GEMINI_SUBJECTS", "NIBIRU_ENABLE_GEMINI", "GEMINI_API_KEY"):
            with patch.dict(os.environ, {key: ""}):
                self.assertEqual(self.client.post(RESEARCH, json={**BRIEF, "webResearch": True}, headers=self.auth).status_code, 503)

    def test_forwards_only_canonical_labels_and_catalog_name(self):
        with patch("backend.discovery.research_web", new_callable=AsyncMock, return_value=gemini._decode(REPLY)) as call:
            result = self.client.post(RESEARCH, headers=self.auth, json={
                **BRIEF, "webResearch": True, "partnerName": "mgk666", "genre": "private", "city": "private",
            })
            self.assertEqual(result.status_code, 200)
            self.assertIn("no-store", result.headers["cache-control"])
            call.assert_awaited_once_with(subject="u1", kind="artist", niche="Muzică și festivaluri", city="nespecificată",
                                          country="România", goal="expunere", genre="", partner="MGK666", artist_type="",
                                          language="ro", requester_role=None)
            self.assertEqual(result.json(), {
                "answer": "  Precedent\nDe confirmat.", "suggestionsHtml": WIDGET,
                "sources": [{"title": "Public source", "url": "https://source.ro/event"}],
            })

    def test_grounded_filters_in_actual_provider_body_ignore_private_data(self):
        requests = []

        def capture(req):
            requests.append(json.loads(req.content))
            return httpx.Response(200, json=REPLY)

        def client(**kw):
            return httpx.AsyncClient(transport=httpx.MockTransport(capture), **kw)

        async def route_to_mock(**kw):
            return await gemini.research_web(client_factory=client, **kw)

        with patch("backend.discovery.research_web", new=route_to_mock), patch.dict(os.environ, {
            "NIBIRU_WIKIDATA_CONTACT": "", "NIBIRU_GEMINI_MODEL": "gemini-test",
        }):
            for kind, genre, marker in (("brand", "Telecom", "complementaritatea produselor"),
                                        ("creator", "Video", "parteneriatele editoriale"),
                                        ("artist", "Rock", "aparițiile")):
                body = {**BRIEF, "webResearch": True, "title": "private_title", "city": "private_city",
                        "genres": [genre, "private_label"], "excludeIds": ["private_id"],
                        "excludeNames": ["private_name"], "language": "en", "requesterRole": "brand",
                        "targetKind": kind, "goal": "private_goal", "profile": "private_notes"}
                result = self.client.post(RESEARCH, json=body, headers=self.auth)
                self.assertEqual(result.status_code, 200)
                sent = requests[-1]
                self.assertEqual(sent["tools"], [{"type": "google_search"}])
                self.assertFalse(sent["store"])
                for expected in ("Scrie în engleză", "Solicitantul este un brand", marker, genre):
                    self.assertIn(expected, sent["input"])
                for private in ("private_", "43210", "2027-07-14", "u1", "synthetic"):
                    self.assertNotIn(private, json.dumps(sent, ensure_ascii=False))

            for invalid in ({"language": "private_language"}, {"requesterRole": "private_role"}):
                result = self.client.post(RESEARCH, json={**body, **invalid}, headers=self.auth)
                self.assertEqual(result.status_code, 422)
            self.assertEqual(len(requests), 3)

    def test_exact_subject_and_valid_model_required_before_provider_request(self):
        self.assertFalse(gemini.grounded_available(None))
        self.assertFalse(gemini.grounded_available(""))
        for invalid in ({"NIBIRU_GEMINI_SUBJECTS": "u10,u2"}, {"NIBIRU_GEMINI_MODEL": "invalid/model"},
                        {"GEMINI_API_KEY": "   "}, {"NIBIRU_ENABLE_GEMINI": "yes"}):
            with patch.dict(os.environ, invalid):
                self.assertFalse(gemini.grounded_available("u1"))
                with self.assertRaises(HTTPException) as exc:
                    self.simulate(httpx.Response(200, json=REPLY))
                self.assertEqual(exc.exception.status_code, 503)
        self.assertFalse(gemini._started)

    def test_rejects_incomplete_unsafe_or_unattributed_responses(self):
        for widget in ("", "<script>bad()</script>"+WIDGET, WIDGET.replace("google.com", "google.com.evil.ro"),
                       WIDGET.replace("href=", 'onclick="bad()" href='), WIDGET.replace("display:flex", "background:url(//bad)")):
            reply = deepcopy(REPLY)
            reply["steps"][1]["result"][0]["search_suggestions"] = widget
            with self.assertRaises(ValueError):
                gemini._decode(reply)
        for key, value in (("status", "incomplete"), ("steps", REPLY["steps"][2:]), ("steps", REPLY["steps"][:2])):
            with self.assertRaises(ValueError):
                gemini._decode({**REPLY, key: value})
        for links in ([], [{"type": "url_citation", "title": "a", "url": "javascript:alert(1)"}]):
            reply = deepcopy(REPLY)
            reply["steps"][2]["content"][0]["annotations"] = links
            with self.assertRaises(ValueError):
                gemini._decode(reply)

    def simulate(self, response, subject="u1"):
        def handler(request):
            self.assertEqual(str(request.url), gemini.API)
            self.assertEqual(request.headers["x-goog-api-key"], "synthetic")
            self.assertEqual(request.headers["Api-Revision"], "2026-05-20")
            body = json.loads(request.content)
            self.assertFalse(body["store"])
            self.assertEqual(body["tools"], [{"type": "google_search"}])
            self.assertNotIn(subject, body["input"])
            return response

        def client(**kw):
            return httpx.AsyncClient(transport=httpx.MockTransport(handler), **kw)

        return asyncio.run(gemini.research_web(subject=subject, kind="artist", niche="Muzică", city="Costinești",
                                               goal="expunere", genre="Trap", partner="", client_factory=client))

    def test_paid_call_bounds_per_account_and_process(self):
        for subject in ("u1", "u2"):
            for _ in range(6):
                result = self.simulate(httpx.Response(200, json=REPLY), subject)
                self.assertEqual(result.answer, "  Precedent\nDe confirmat.")
            with self.assertRaises(HTTPException) as exc:
                self.simulate(httpx.Response(200, json=REPLY), subject)
            self.assertEqual(exc.exception.status_code, 429)

    def test_provider_errors_not_disclosed_or_retried(self):
        for response in (httpx.Response(429, text="synthetic"), httpx.Response(200, text="not JSON"),
                         httpx.Response(200, json={"error": "synthetic"}), httpx.Response(200, json={"big": "z"*gemini.MAX_BODY})):
            with self.assertRaises(HTTPException) as exc:
                self.simulate(response)
            self.assertEqual(exc.exception.status_code, 429 if response.status_code == 429 else 502)
            self.assertNotIn("synthetic", exc.exception.detail)
        self.assertEqual(len(gemini._started), 4)
        self.assertFalse(gemini._busy)
