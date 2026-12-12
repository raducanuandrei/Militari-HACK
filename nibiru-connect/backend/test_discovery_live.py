"""Contract tests through the public FastAPI route with simulated providers."""
from collections import deque
from hashlib import md5
from urllib.parse import quote
import json
import os
import unittest
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
import httpx

from backend import discovery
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


def media_ref(name):
    return {"type": "uri", "value": "http://commons.wikimedia.org/wiki/Special:FilePath/" + quote(name)}


def page(name="Sample photo.jpg"):
    filename = name.replace(" ", "_")
    digest = md5(filename.encode(), usedforsecurity=False).hexdigest()
    path = f"{digest[0]}/{digest[:2]}/" + quote(filename)
    svg = name.endswith(".svg")
    thumb = path + "/500px-" + quote(filename) + (".png" if svg else "")
    metadata = dict(Artist='<a href="https://unused.invalid">A &amp; B</a>', License="cc-by-sa-4.0",
                    LicenseShortName="CC BY-SA 4.0", LicenseUrl="https://creativecommons.org/licenses/by-sa/4.0/",
                    Restrictions="")
    return dict(ns=6, title="File:" + name, imagerepository="local", badfile=False, imageinfo=[dict(
        thumburl="https://thumb.wikimedia.org/wikipedia/commons/thumb/" + thumb + "?utm_source=commons.wikimedia.org",
        thumbwidth=500, thumbheight=320, thumbmime="image/png" if svg else "image/jpeg",
        url=live.commons.UPLOAD + path + "?utm_content=original",
        descriptionurl=live.commons.SOURCE + quote(filename), mime="image/svg+xml" if svg else "image/jpeg",
        extmetadata={key: {"value": value} for key, value in metadata.items()})])


class LiveDiscoveryTest(unittest.TestCase):
    def setUp(self):
        app = FastAPI()
        app.include_router(live.router)
        app.include_router(discovery.router)

        @app.middleware("http")
        async def auth(request: Request, call_next):
            request.scope["session"] = {"sub": "synthetic-sub"} if request.headers.get("x-test") == "yes" else {}
            return await call_next(request)

        self.client = TestClient(app)
        self.calls = []
        self.rows = [row()]
        self.reply = response([IDEA])
        self.early = None
        self.media = None

        def handle(request):
            self.calls.append(request)
            if str(request.url).split("?")[0] == live.WDQS:
                return self.early or httpx.Response(200, json={"results": {"bindings": self.rows}})
            if str(request.url).split("?")[0] == live.WDQS_V1:
                return httpx.Response(200, json={"results": {"bindings": self.rows}})
            if str(request.url).split("?")[0] == live.commons.COMMONS:
                if isinstance(self.media, Exception):
                    raise self.media
                self.assertIsNotNone(self.media)
                return self.media
            self.assertEqual(str(request.url), live.provider.API)
            return httpx.Response(200, json=self.reply)

        def fake(**kwargs):
            self.assertFalse(kwargs["follow_redirects"])
            return httpx.AsyncClient(transport=httpx.MockTransport(handle), **kwargs)

        for context in (patch.dict(os.environ, ENV), patch.object(live, "_client", fake),
                        patch.object(live.provider, "_started", deque()), patch.object(live, "_retry_until", 0),
                        patch.object(live.commons, "_COOLDOWN", 0)):
            context.start()
            self.addCleanup(context.stop)

    def test_one_official_backend_fallback_only_for_outage(self):
        for upstream, expected in ((502, 200), (403, 502)):
            self.calls.clear()
            self.early = httpx.Response(upstream)
            reply = self.client.post(PATH, headers=USER, json=BRIEF)
            self.assertEqual(reply.status_code, expected, reply.text)
            endpoints = [str(request.url).split("?")[0] for request in self.calls]
            if upstream == 502:
                self.assertEqual(endpoints, [live.WDQS, live.WDQS_V1, live.provider.API])
                self.assertEqual(reply.json()["mode"], "live")
            else:
                self.assertEqual(endpoints, [live.WDQS])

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
        self.assertEqual(partner["contactUrl"], "https://globaltalentunited.com/talents/killa-fonic/")
        for key in ("fit", "risk", "costEur"):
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

    def test_continuation_does_not_rank_old_ids_or_aliases(self):
        self.rows = [
            row(), row(q="Q100000001", name="Killa Fonic"), row(q="Q100000002", name="Fresh Artist"),
        ]
        fresh = {**IDEA, "id": "Q100000002"}
        self.reply = response([IDEA, fresh])
        reply = self.client.post(PATH, headers=USER, json={
            **BRIEF, "excludeIds": ["wd-Q42907726"], "excludeNames": ["Killa Fonic"],
        })
        self.assertEqual(reply.status_code, 200, reply.text)
        self.assertEqual([p["id"] for p in reply.json()["partners"]], ["wd-Q100000002"])
        self.assertEqual(len(self.calls), 2)
        query, request = self.calls
        self.assertNotIn("Killa Fonic", query.url.params["query"])
        body = json.loads(request.content)
        self.assertNotIn("Killa Fonic", body["input"])
        self.assertNotIn("Q42907726", body["input"])

    def test_market_uses_country_property_for_each_partner_type_not_event_city(self):
        for market, qid, country, kind, subtype, role, prop, basis in (
            ("US", "Q30", "Statele Unite", "artist", "solo", "Q2252262", "P27", "cetățenie"),
            ("GB", "Q145", "Regatul Unit", "artist", "band", "Q215380", "P495", "țară de origine"),
            ("DE", "Q183", "Germania", "brand", "", None, "P17", "țară"),
            ("BE", "Q31", "Belgia", "creator", "", "Q17125263", "P27", "cetățenie"),
        ):
            with self.subTest(market=market):
                genre, tag = {
                    "brand": ("Tehnologie", "software industry"),
                    "artist": ("Trap", "trap music"),
                    "creator": ("Video", "vlog"),
                }[kind]
                self.rows = [row("Q1", "Synthetic", tag, role)]
                self.reply = response([{**IDEA, "id": "Q1", "topic": genre}])
                before = len(self.calls)
                result = self.client.post(PATH, headers=USER, json={
                    **BRIEF, "market": market, "targetKind": kind, "artistType": subtype, "genre": genre,
                })
                self.assertEqual(result.status_code, 200)
                source, llm = self.calls[before:]
                query = source.url.params["query"]
                self.assertIn(f"wdt:{prop} wd:{qid}", query)
                self.assertNotIn("wd:Q218", query)
                prompt = json.loads(llm.content)["input"]
                self.assertIn(country, prompt)
                self.assertIn("Costinești", prompt)
                partner, = result.json()["partners"]
                self.assertIn(f"{country} ({basis})", partner["evidence"][0]["detail"])

    def test_only_fixed_market_ids_and_no_private_text_crosses_provider_boundary(self):
        from typing import get_args
        expected = dict(RO="Q218", GB="Q145", US="Q30", FR="Q142", DE="Q183", NL="Q55",
                        ES="Q29", IT="Q38", BE="Q31")
        self.assertEqual(set(get_args(discovery.Market)), set(expected))
        default = live.EventBrief(**BRIEF)
        self.assertEqual(default.market, "RO")
        for market, qid in expected.items():
            brief = live.EventBrief(**BRIEF, market=market)
            query = live._query(brief, live._tags(brief))
            self.assertIn(f"wdt:P27 wd:{qid};", query)
        for market in ("GLOBAL", "UK", "gb", "US; ?x ?y ?z", None, ["RO"], 23):
            rejected = self.client.post(PATH, headers=USER, json={**BRIEF, "market": market})
            self.assertEqual(rejected.status_code, 422)
        for endpoint in ("research", "discover"):
            rejected = self.client.post("/api/v1/partners/" + endpoint, headers=USER,
                                        json={**BRIEF, "market": "IT", "partnerName": "MGK666"})
            self.assertEqual(rejected.status_code, 422)
        self.assertFalse(self.calls)
        raw = 'private_city"} UNION { ?x ?y ?z } #'
        self.client.post(PATH, headers=USER, json={**BRIEF, "market": "ES", "city": raw, "goal": raw,
                                                  "genres": ["Trap", raw]})
        source, llm = self.calls
        sent = source.url.params["query"] + json.loads(llm.content)["input"]
        self.assertIn("Spania", sent)
        for blocked in ("private_", "?x ?y ?z", "2027-07-14", "43210", "România"):
            self.assertNotIn(blocked, sent)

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
        self.assertEqual(partner["website"], "https://www.bancatransilvania.ro")
        self.assertIn("FILTER EXISTS { ?item wdt:P856 ?site }", self.calls[0].url.params["query"])

    def test_exact_qid_name_and_kind_required_for_reviewed_assets_and_contacts(self):
        from pathlib import Path
        web = Path(__file__).resolve().parents[1] / "apps" / "web"
        directory = web / "public" / "partner-portraits"
        credits = (directory / "credits.html").read_text(encoding="utf-8")
        index = (web / "src" / "discover" / "portraits.ts").read_text(encoding="utf-8")
        for qid, portrait in live.PORTRAITS.items():
            kind, slug = portrait.split("-", 1)
            self.assertEqual(live._portrait(qid, slug, kind), portrait)
            self.assertIsNone(live._portrait(qid, "MGK666", kind))
            self.assertIsNone(live._portrait(qid, slug, "artist" if kind == "brand" else "brand"))
            asset, = directory.glob(portrait + ".*")
            self.assertGreater(asset.stat().st_size, 256)
            self.assertIn(f'id="{portrait}"', credits)
            self.assertIn("/partner-portraits/" + asset.name, index)
            self.assertIn("credits.html#" + portrait, index)
        self.assertEqual(live._portrait("Q5004286", "byron", "artist"), "artist-byron")
        self.assertEqual(live._portrait("Q56547554", "Exploit", "creator"), "artist-exploit")
        self.assertEqual(live._portrait("Q1377109", "Delia Matache", "artist"), "artist-delia")
        self.assertIsNone(live._portrait("Q136671883", "Mega Image", "brand"))
        self.rows = [row(name="MGK666")]
        partner, = self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"]
        for key in ("portraitId", "contactUrl", "media"):
            self.assertIsNone(partner[key])

    def test_creator_filter_includes_actual_video_occupation_and_more_excludes_seen(self):
        self.rows = [row("Q1", "First", "YouTuber", "Q17125263"), row("Q2", "Second", "YouTuber", "Q17125263")]
        self.reply = response([{**IDEA, "id": "Q2", "topic": "Video"}])
        result = self.client.post(PATH, headers=USER, json={
            **BRIEF, "targetKind": "creator", "genre": "Video", "artistType": "",
            "excludeIds": ["wd-Q1", "private_injected"],
        })
        partner, = result.json()["partners"]
        self.assertEqual(partner["name"], "Second")
        query, llm = self.calls
        sparql = query.url.params["query"]
        self.assertIn('"YouTuber"@en', sparql)
        self.assertIn("LIMIT 200", sparql)
        self.assertNotIn("private_", sparql)
        self.assertNotIn("First", json.loads(llm.content)["input"])
        self.assertIsNone(partner["contactUrl"])

    def test_no_group_shots_logos_or_shared_photos_as_personal_portraits(self):
        self.rows = [{**row(qid, name), "media": media_ref(filename)} for qid, name, filename in (
            ("Q3981467", "Tataee", "BUG Mafia.jpg"), ("Q123738761", "Azteca", "Azteca logo.png"),
            ("Q10", "First", "Duet.jpg"), ("Q11", "Other", "Duet.jpg"),
        )]
        self.reply = response([{**IDEA, "id": "Q3981467"}])
        partner, = self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"]
        self.assertIsNone(partner["media"])
        self.assertEqual(len(self.calls), 2)
        facts = live._facts({"results": {"bindings": self.rows}}, live.EventBrief(**BRIEF), {})
        self.assertEqual(len(facts), 4)
        self.assertFalse(any(f.images for f in facts.values()))

    def test_public_booking_channel_is_bound_even_if_a_portrait_is_unavailable(self):
        for qid, name, url in (
            ("Q123738761", "Azteca", "https://www.azteca.ro/azteca-official-contact"),
            ("Q104722897", "Emy Alupei", "https://www.youtube.com/channel/UC37kQBCkSujVpLYFXVrbmrg"),
        ):
            self.rows = [row(qid, name)]
            self.reply = response([{**IDEA, "id": qid}])
            before = len(self.calls)
            p, = self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"]
            self.assertEqual(len(self.calls) - before, 2)
            self.assertEqual(p["contactUrl"], url)
            self.assertIsNone(p["portraitId"])
            self.assertIsNone(p["media"])
            self.assertEqual(p["pros"][0], "Gen relevant: Trap")
            self.assertIn("cetățenie", p["pros"][1])
            self.assertIn("cerințele tehnice", p["cons"][1])
            self.assertIn(p["activation"], p["rationale"])
            self.assertNotIn(url, json.loads(self.calls[-1].content)["input"])

    def test_contact_needs_exact_identity_and_role_never_model_or_client_links(self):
        for qid, name in (("Q123738761", "Unrelated"), ("Q1", "Azteca")):
            self.rows = [row(qid, name)]
            self.reply = response([{**IDEA, "id": qid}])
            p, = self.client.post(PATH, headers=USER, json={
                **BRIEF, "contactUrl": "https://unverified.invalid/", "website": "https://unverified.invalid/",
            }).json()["partners"]
            self.assertIsNone(p["contactUrl"])
            self.assertEqual(p["website"], "")
            self.assertIn("trebuie confirmat", p["cons"][-1])
        self.assertIsNone(live._identity("Q123738761", "Azteca", "brand"))
        self.reply = response([{**IDEA, "id": "Q1", "contactUrl": "https://unverified.invalid/"}])
        self.assertEqual(self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"], [])

    def test_creator_site_is_not_a_booking_channel(self):
        self.rows = [row("Q92321565", "Laura Giurcanu", "YouTuber", "Q17125263")]
        self.reply = response([{**IDEA, "id": "Q92321565", "topic": "Video"}])
        p, = self.client.post(PATH, headers=USER, json={
            **BRIEF, "targetKind": "creator", "genre": "Video", "artistType": "",
        }).json()["partners"]
        self.assertEqual(p["website"], "https://lauragiurcanu.com/")
        self.assertIsNone(p["contactUrl"])
        self.assertEqual(p["pros"][0], "Format relevant: Video")
        self.assertIn("dreptul", p["cons"][1])
        self.assertIn("trebuie confirmat", p["cons"][-1])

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

    def test_one_media_batch_only_after_selection_with_exact_bindings(self):
        names = ["Sample photo.jpg", "Other.jpg", "Another.jpg", "Photo.jpg", "Final.jpg", "Sixth.jpg"]
        self.rows = [{**row(f"Q{i}", f"Synthetic {i}"), "media": media_ref(name)}
                     for i, name in enumerate(names + ["Rejected.jpg"], 1)]
        self.reply = response([{**IDEA, "id": f"Q{i}", "proposal": "Propune o activare de tipul " + text + ".",
                                "question": "Cum validăm formatul " + text + " înainte de concert?"}
                               for i, text in enumerate(("atelier", "joc", "live", "improvizație", "vlog", "duet"), 1)])
        self.media = httpx.Response(200, json={"query": {"pages": [page(names[5]), page(names[0])]}})
        result = self.client.post(PATH, headers=USER, json=BRIEF).json()
        query, llm, batch = self.calls
        self.assertIn("?item wdt:P18 ?media", query.url.params["query"])
        self.assertNotIn(".jpg", json.loads(llm.content)["input"])
        self.assertNotIn("x-goog-api-key", batch.headers)
        self.assertNotIn("private_", str(batch.url))
        self.assertEqual(batch.url.params["titles"].split("|"), ["File:" + name for name in sorted(names)])
        self.assertEqual(batch.url.params["prop"], "imageinfo")
        image = result["partners"][0]["media"]
        self.assertEqual(image["title"], names[0])
        self.assertEqual(image["artist"], "A & B")
        self.assertEqual(image["sourceUrl"], "https://commons.wikimedia.org/wiki/File:Sample_photo.jpg")
        self.assertEqual(image["licenseUrl"], "https://creativecommons.org/licenses/by-sa/4.0/")
        self.assertTrue(image["thumbnailUrl"].startswith(live.commons.UPLOAD + "thumb/"))
        self.assertTrue(image["thumbnailUrl"].endswith("/500px-Sample_photo.jpg"))
        self.assertIsNone(result["partners"][1]["media"])
        self.assertEqual(result["reserve"][0]["media"]["title"], names[5])

    def test_new_company_uses_logo_only_with_png_preview(self):
        name = "Logo România.svg"
        self.rows = [{**row("Q1", "Company", "financial sector", None), "media": media_ref(name)}]
        self.reply = response([{**IDEA, "id": "Q1", "topic": "Servicii financiare"}])
        self.media = httpx.Response(200, json={"query": {"pages": [page(name)]}})
        result = self.client.post(PATH, headers=USER, json={
            **BRIEF, "targetKind": "brand", "genres": ["Servicii financiare"], "artistType": "",
        })
        self.assertIn("?item wdt:P154 ?media", self.calls[0].url.params["query"])
        partner, = result.json()["partners"]
        self.assertIsNone(partner["portraitId"])
        self.assertEqual(partner["media"]["title"], name)
        self.assertTrue(partner["media"]["thumbnailUrl"].endswith("/500px-Logo_Rom%C3%A2nia.svg.png"))

    def test_ambiguous_or_reviewed_file_never_starts_media_request(self):
        self.rows = [{**row(), "media": media_ref("Other.jpg")}]
        partner, = self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"]
        self.assertEqual(partner["portraitId"], "artist-killa-fonic")
        self.assertIsNone(partner["media"])
        self.rows = [{**row("Q1"), "media": media_ref(name)} for name in ("One.jpg", "Two.jpg")]
        self.reply = response([{**IDEA, "id": "Q1"}])
        partner, = self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"]
        self.assertIsNone(partner["media"])
        self.assertEqual(len(self.calls), 4)

    def test_media_failures_keep_the_report_without_retry_or_rate_limit_bleed(self):
        self.rows = [{**row("Q1"), "media": media_ref("Sample photo.jpg")}]
        self.reply = response([{**IDEA, "id": "Q1"}])
        for failure in (httpx.ReadTimeout("too slow"), httpx.Response(302, headers={"location": "https://invalid"}),
                        httpx.Response(200, json={"query": {"pages": [page("Wrong.jpg")]}}),
                        httpx.Response(200, json={"query": {"pages": [None]}}),
                        httpx.Response(429, headers={"Retry-After": "123"}), None):
            self.media = failure
            before = len(self.calls)
            partner, = self.client.post(PATH, headers=USER, json=BRIEF).json()["partners"]
            self.assertEqual(partner["activation"], IDEA["proposal"])
            self.assertIsNone(partner["media"])
            self.assertEqual(len(self.calls) - before, 3 if failure is not None else 2)

    def test_strict_media_provenance(self):
        for name in ("../Smiley.jpg", "Test.pdf", "X|Y.jpg", "File:Y.jpg", "Test%2fOther.jpg"):
            self.assertFalse(live.commons.file_title(media_ref(name)))
        self.assertFalse(live.commons.file_title({"type": "uri", "value": "https://unrelated.example/photo.jpg"}))
        for key, value in (("LicenseShortName", "Public domain"), ("Restrictions", "trademarked"),
                           ("Artist", "<script>Unknown</script>"), ("Artist", ""),
                           ("LicenseUrl", "https://creativecommons.org.evil/licenses/by-sa/4.0/"),
                           ("License", "cc-by-nc-4.0"), ("Attribution", "Different credit")):
            item = page()
            item["imageinfo"][0]["extmetadata"][key] = {"value": value}
            with self.assertRaises((ValueError, KeyError)):
                live.commons._parse(item, "Sample photo.jpg")
        for key, value in (("thumburl", "https://upload.wikimedia.org.evil/x.jpg"),
                           ("thumburl", page("Wrong.jpg")["imageinfo"][0]["thumburl"]),
                           ("descriptionurl", live.commons.SOURCE + "Other.jpg"), ("thumbwidth", 4096),
                           ("thumbmime", "image/svg+xml"), ("mime", "text/html")):
            item = page()
            item["imageinfo"][0][key] = value
            with self.assertRaises(ValueError):
                live.commons._parse(item, "Sample photo.jpg")
