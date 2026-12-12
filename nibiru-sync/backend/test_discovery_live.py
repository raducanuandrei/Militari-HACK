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
