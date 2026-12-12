"""Contract tests through the public FastAPI route with two simulated providers."""
from collections import deque
import json
import os
import unittest
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
import httpx

from backend import discovery_live as live

PATH = "/api/v1/partners/live"
BRIEF = dict(title="private_event", genre="Trap", city="Costinești", targetKind="artist", artistType="solo",
             category="Muzică și festivaluri", webResearch=True, budgetEur=43210, audience="private_audience",
             eventDate="2027-07-14", contribution="private_deal")
USER = {"x-test": "yes"}
ENV = dict(AUTH_DISABLED="false", NIBIRU_ENABLE_GEMINI="1", GEMINI_API_KEY="synthetic-key",
           NIBIRU_GEMINI_SUBJECTS="synthetic-sub", NIBIRU_GEMINI_MODEL="gemini-4-hydrogen",
           NIBIRU_WIKIDATA_CONTACT="https://github.com/app")


def entity(q):
    return {"type": "uri", "value": "http://www.wikidata.org/entity/" + q}


def literal(text):
    return {"type": "literal", "xml:lang": "en", "value": text}


def row(q="Q42907726", name="Killa Fonic", topic="trap music", role="Q2252262"):
    data = {"item": entity(q), "name": literal(name), "tag": literal(topic)}
    if role:
        data["role"] = entity(role)
    return data


IDEA = {"id": "Q42907726", "topic": "Trap", "proposal": "Propune un set scurt de trap cu moment de improvizație.",
        "question": "Ce limite sunt pentru durata setului de trap?"}


def response(reports):
    block = {"type": "text", "text": json.dumps({"reports": reports})}
    return {"status": "completed", "steps": [{"type": "thought"}, {"type": "model_output", "content": [block]}]}


class LiveDiscoveryTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(live.router)

        @app.middleware("http")
        async def auth(request: Request, call_next):
            request.scope["session"] = {"sub": "synthetic-sub"} if request.headers.get("x-test") == "yes" else {}
            return await call_next(request)

        self.client = TestClient(app)
        self.calls = []
        self.rows = [row()]
        self.reply = response([IDEA])
        self.early = None

        def handle(request):
            self.calls.append(request)
            if str(request.url).split("?")[0] == live.WDQS:
                return self.early or httpx.Response(200, json={"results": {"bindings": self.rows}})
            self.assertEqual(str(request.url), live.provider.API)
            return httpx.Response(200, json=self.reply)

        def fake(**kwargs):
            self.assertFalse(kwargs["follow_redirects"])
            return httpx.AsyncClient(transport=httpx.MockTransport(handle), **kwargs)

        for context in (patch.dict(os.environ, ENV), patch.object(live, "_client", fake),
                        patch.object(live.provider, "_started", deque()), patch.object(live, "_retry_until", 0)):
            context.start()
            self.addCleanup(context.stop)

    def test_explicit_and_private(self):
        self.assertTrue(live.live_available("synthetic-sub"))
        self.assertFalse(live.live_available("another-sub"))
        for headers, body, code in (({}, BRIEF, 401), (USER, {**BRIEF, "webResearch": False}, 422),
                                    ({**USER, "origin": "https://foreign.ro"}, BRIEF, 403)):
            self.assertEqual(self.client.post(PATH, headers=headers, json=body).status_code, code)
        for key in ("NIBIRU_WIKIDATA_CONTACT", "GEMINI_API_KEY", "NIBIRU_GEMINI_SUBJECTS", "NIBIRU_ENABLE_GEMINI"):
            with patch.dict(os.environ, {key: ""}):
                self.assertFalse(live.live_available("synthetic-sub"))
                self.assertEqual(self.client.post(PATH, headers=USER, json=BRIEF).status_code, 503)
        self.assertFalse(self.calls)

    def test_sourced_non_grounded_report_and_only_allowed_public_data(self):
        result = self.client.post(PATH, headers=USER, json=BRIEF)
        self.assertEqual(result.status_code, 200)
        self.assertIn("no-store", result.headers["cache-control"])
        self.assertEqual(len(self.calls), 2)
        query, llm = self.calls
        self.assertNotIn("x-goog-api-key", query.headers)
        self.assertEqual(llm.headers["x-goog-api-key"], ENV["GEMINI_API_KEY"])
        self.assertIn("wdt:P27 wd:Q218", query.url.params["query"])
        self.assertIn('"trap music"@en', query.url.params["query"])
        body = json.loads(llm.content)
        self.assertNotIn("tools", body)
        self.assertFalse(body["store"])
        self.assertEqual(body["response_format"]["mime_type"], "application/json")
        for string in ("private_", "2027-07-14", "43210", "synthetic-sub"):
            self.assertNotIn(string, body["input"] + query.url.params["query"])
        self.assertEqual(result.json()["mode"], "live")
        partner, = result.json()["partners"]
        self.assertEqual(partner["id"], "wd-Q42907726")
        self.assertEqual(partner["portraitId"], "artist-killa-fonic")
        self.assertEqual(partner["evidence"][0]["url"], "https://www.wikidata.org/wiki/Q42907726")
        self.assertEqual(partner["activation"], IDEA["proposal"])
        self.assertEqual(partner["cons"][0], IDEA["question"])
        for key in ("fit", "risk", "costEur", "contactUrl"):
            self.assertIsNone(partner[key])

    def test_source_absent_malformed_or_wrong_role_never_generates_or_falls_back(self):
        self.rows = [row(role="Q130857"), row(topic="pop music"), row(name="http://bad.ro"), row(q="Q1/../../evil")]
        result = self.client.post(PATH, headers=USER, json=BRIEF)
        self.assertEqual(result.json()["partners"], [])
        self.assertEqual(len(self.calls), 1)
        self.rows = [row()]
        empty = self.client.post(PATH, headers=USER, json={**BRIEF, "excludeIds": ["wd-Q42907726"]})
        self.assertEqual(empty.json()["partners"], [])
        self.assertEqual(len(self.calls), 2)
        unknown = self.client.post(PATH, headers=USER, json={**BRIEF, "genre": "private text"})
        self.assertEqual(unknown.json()["partners"], [])
        self.assertEqual(len(self.calls), 2)

    def test_no_invented_facets_links_or_model_names(self):
        self.reply = response([{**IDEA, **changed} for changed in (
            {"id": "Q999"}, {"topic": "Hip-hop"}, {"question": "Date disponibile la https://bad.ro?"},
            {"proposal": "Propune un tarif de 1234 EUR artistului."}, {"score": 99},
            {"name": "Invented"}, {"website": "https://bad.ro"}, {"photo": "http://bad.ro"},
        )])
        result = self.client.post(PATH, headers=USER, json=BRIEF)
        self.assertEqual(result.json()["partners"], [])
        self.assertEqual(result.json()["reserve"], [])

    def test_brand_exact_identity_only(self):
        self.rows = [row(q="Q806161", name="Banca Transilvania", topic="financial sector", role=None)]
        self.reply = response([dict(id="Q806161", topic="Servicii financiare",
                                    proposal="Propune un atelier despre operațiuni bancare la festival.",
                                    question="Cine se ocupă de înscrierile la atelier?")])
        result = self.client.post(PATH, headers=USER, json={
            **BRIEF, "targetKind": "brand", "genres": ["Servicii financiare"], "artistType": "",
        })
        self.assertIn("wdt:P452", self.calls[0].url.params["query"])
        partner, = result.json()["partners"]
        self.assertEqual(partner["portraitId"], "brand-banca-transilvania")
        self.assertEqual(partner["artistType"], "")

    def test_unique_eight_max_and_no_unknown_photo(self):
        self.rows = [row(q="Q"+str(i), name="Synthetic "+str(i)) for i in range(1, 9)]
        self.reply = response([dict(id="Q"+str(i), topic="Trap",
                                    proposal="Propune o activare de tipul " + text + ".",
                                    question="Cum validăm formatul " + text + " înainte de concert?")
                               for i, text in enumerate(("atelier", "joc", "live", "improvizație", "vlog",
                                                         "duet", "interviu", "imersiune"), 1)])
        result = self.client.post(PATH, headers=USER, json=BRIEF).json()
        self.assertEqual(len(result["partners"]), 5)
        self.assertEqual(len(result["reserve"]), 3)
        self.assertFalse(result["hasMore"])
        self.assertTrue(all(not p["portraitId"] for p in result["partners"]))

    def test_no_grounded_provider_data_allowed(self):
        self.reply["steps"].insert(0, {"type": "google_search_result", "result": []})
        result = self.client.post(PATH, headers=USER, json=BRIEF)
        self.assertEqual(result.status_code, 502)
        self.assertNotIn("partners", result.json())

    def test_429_cooldown_and_no_retry(self):
        self.early = httpx.Response(429, headers={"Retry-After": "180"}, text="internal-error")
        for _ in range(2):
            result = self.client.post(PATH, headers=USER, json=BRIEF)
            self.assertEqual(result.status_code, 429)
            self.assertNotIn("internal-error", result.text)
        self.assertEqual(len(self.calls), 1)
        self.assertFalse(live.provider._busy)
