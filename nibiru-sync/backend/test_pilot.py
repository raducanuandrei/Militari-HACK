"""Vercel authentication uses real OIDC/JWKS validation with local signing and mocked HTTP."""
from __future__ import annotations

import base64
import hashlib
import json
import os
import time
import unittest
from collections import deque
from unittest.mock import AsyncMock, patch
from urllib.parse import parse_qs, urlsplit

import httpx
from fastapi.testclient import TestClient
from joserfc import jwt
from joserfc.jwk import RSAKey

from . import pilot
from . import discovery_gemini
from .discovery_gemini import ResearchResult

HOST = "nibiru-git-pilot-example.vercel.app"
ORIGIN = "https://" + HOST
ENV = {
    "VERCEL": "1", "VERCEL_ENV": "preview", "VERCEL_BRANCH_URL": HOST,
    "VERCEL_URL": "nibiru-deploy-111-example.vercel.app",
    "VERCEL_PROJECT_PRODUCTION_URL": "nibiru-prod-example.vercel.app",
    "AUTH_DISABLED": "false", "NIBIRU_ENABLE_VERCEL_PILOT": "1", "NIBIRU_PILOT_ORIGIN": ORIGIN,
    "NIBIRU_VERCEL_CLIENT_ID": "fixture-app", "NIBIRU_VERCEL_CLIENT_SECRET": "fake-oauth-secret",
    "NIBIRU_PILOT_SESSION_SECRET": "fake-this-is-a-long-test-cookie-signing-key",
    "NIBIRU_PILOT_BOOTSTRAP_SUB": "1",
}
SUB = "345e869043f1e55f8bdc837c"
APPROVED = "vercel:" + SUB
BRIEF = {"title": "Eveniment exemplu", "category": "Sport și fitness", "city": "București",
         "goal": "Produse și servicii", "targetKind": "brand", "webResearch": True}
KEY = RSAKey.generate_key(2048, parameters={"kid": "demo-oidc-key"})
FOREIGN_KEY = RSAKey.generate_key(2048, parameters={"kid": "demo-oidc-key"})


class PilotTests(unittest.TestCase):
    def setUp(self):
        self.provider_calls = []
        self.pending = {}
        self.token_claims = {}
        self.code_seen = set()
        self.signing_key = KEY
        self.settings = patch.dict(os.environ, {
            **ENV, "NIBIRU_GEMINI_SUBJECTS": APPROVED, "NIBIRU_ENABLE_GEMINI": "1",
            "NIBIRU_WIKIDATA_CONTACT": "https://www.hackstage.ai/contact", "GEMINI_API_KEY": "fixture-never-live",
        })
        self.settings.start()
        self.addCleanup(self.settings.stop)
        self.app = pilot.create_app(ENV, transport=httpx.MockTransport(self.provider))
        self.browser = TestClient(self.app, base_url=ORIGIN, follow_redirects=False)
        self.addCleanup(self.browser.close)

    def provider(self, request: httpx.Request) -> httpx.Response:
        self.provider_calls.append(request)
        if str(request.url) == pilot.JWKS_URL:
            return httpx.Response(200, json={"keys": [KEY.as_dict()]})
        if str(request.url) != pilot.TOKEN_URL:
            raise AssertionError("Unexpected provider destination")
        params = parse_qs(request.content.decode())
        code = params["code"][0]
        if code in self.code_seen:
            return httpx.Response(400, json={"error": "invalid_grant"})
        self.code_seen.add(code)
        proof = hashlib.sha256(params["code_verifier"][0].encode("ascii")).digest()
        self.assertEqual(self.pending["code_challenge"], base64.urlsafe_b64encode(proof).decode().rstrip("="))
        self.assertEqual(params["redirect_uri"], [ORIGIN + pilot.CALLBACK])
        self.assertEqual(params["grant_type"], ["authorization_code"])
        self.assertTrue(request.headers["Authorization"].startswith("Basic "))
        now = int(time.time())
        token = jwt.encode({"alg": "RS256", "kid": "demo-oidc-key"}, {
            "iss": pilot.ISSUER, "sub": SUB, "aud": ENV["NIBIRU_VERCEL_CLIENT_ID"],
            "iat": now - 1, "nbf": now - 1, "exp": now + 700, "nonce": self.pending["nonce"],
            **self.token_claims,
        }, self.signing_key)
        return httpx.Response(200, json={"id_token": token, "access_token": "fixture-private-access",
                                         "token_type": "Bearer", "refresh_token": "fixture-ignored-refresh"})

    def login(self, browser=None):
        instance = self.browser if browser is None else browser
        auth = instance.get(pilot.API + "/login")
        self.assertEqual(auth.status_code, 303, auth.text)
        url = urlsplit(auth.headers["location"])
        self.assertEqual(f"{url.scheme}://{url.netloc}{url.path}", pilot.AUTHORIZE_URL)
        parsed = parse_qs(url.query)
        self.assertEqual(parsed["response_type"], ["code"])
        self.assertEqual(parsed["scope"], ["openid"])
        self.assertEqual(parsed["code_challenge_method"], ["S256"])
        self.assertEqual(parsed["redirect_uri"], [ORIGIN + pilot.CALLBACK])
        cookie = auth.headers["set-cookie"]
        self.assertTrue(cookie.startswith(pilot.SESSION_COOKIE + "="))
        for flag in ("httponly", "samesite=lax", "secure", "path=/"):
            self.assertIn(flag, cookie.lower())
        self.assertNotIn("domain=", cookie.lower())
        self.pending = {key: items[0] for key, items in parsed.items()}
        return self.pending

    def callback(self, browser=None, **options):
        instance = self.browser if browser is None else browser
        return instance.get(pilot.CALLBACK, params={
            "state": self.pending["state"], "code": f"code-{len(self.code_seen)}", "iss": pilot.ISSUER,
            **options,
        })

    def authenticated(self, browser=None):
        self.login(browser)
        finished = self.callback(browser)
        self.assertEqual(finished.status_code, 303, finished.text)
        self.assertNotIn("fixture-private-access", finished.headers.get("set-cookie", ""))
        self.assertNotIn("fixture-ignored-refresh", finished.headers.get("set-cookie", ""))
        return finished

    def search(self, path=pilot.RESEARCH, browser=None, **overrides):
        instance = self.browser if browser is None else browser
        return instance.post(path, json={**BRIEF, **overrides}, headers={"origin": ORIGIN})

    def test_cfg_accepts_only_bound_api_preview_alias(self):
        from .pilot import read_config
        env = dict(ENV, VERCEL_BRANCH_URL="", VERCEL_URL="nibiru-pilot-a01234567-owner-team.vercel.app",
                   NIBIRU_PILOT_PROJECT_SLUG="nibiru-pilot", NIBIRU_PILOT_TEAM_SLUG="owner-team",
                   NIBIRU_PILOT_ORIGIN="https://nibiru-pilot-owner-team.vercel.app",
                   VERCEL_PROJECT_PRODUCTION_URL="nibiru-pilot.vercel.app")
        self.assertIsNotNone(read_config(env))
        for overrides in (
            {"VERCEL_ENV": "production"},
            {"VERCEL_URL": "another-app-a01234567-owner-team.vercel.app"},
            {"VERCEL_URL": "nibiru-pilot-a01234567-other-team.vercel.app"},
            {"NIBIRU_PILOT_ORIGIN": "https://another-app-owner-team.vercel.app"},
            {"VERCEL_PROJECT_PRODUCTION_URL": "nibiru-pilot-owner-team.vercel.app"},
            {"NIBIRU_PILOT_PROJECT_SLUG": ""},
        ):
            self.assertIsNone(read_config(dict(env, **overrides)), overrides)

    def test_feature_flag_and_official_preview_hosts_only(self):
        for config in (
            {"VERCEL_ENV": "production"}, {"VERCEL": "0"}, {"NIBIRU_ENABLE_VERCEL_PILOT": "0"},
            {"NIBIRU_PILOT_ORIGIN": "https://other.example.com"}, {"NIBIRU_PILOT_ORIGIN": ORIGIN + "/"},
            {"NIBIRU_PILOT_ORIGIN": "http://" + HOST}, {"VERCEL_BRANCH_URL": "unrelated.vercel.app"},
            {"VERCEL_PROJECT_PRODUCTION_URL": HOST}, {"AUTH_DISABLED": "true"}, {"NIBIRU_VERCEL_CLIENT_SECRET": ""},
        ):
            with self.subTest(config=config), TestClient(pilot.create_app({**ENV, **config}), base_url=ORIGIN) as inactive:
                self.assertFalse(inactive.get(pilot.PILOT_HEALTH).json()["configured"])
                self.assertFalse(inactive.get(pilot.PILOT_STATUS).json()["liveResearchAvailable"])
                self.assertEqual(inactive.get(pilot.API + "/login").status_code, 404)
                self.assertEqual(inactive.post(pilot.RESEARCH, json=BRIEF).status_code, 404)

    def test_only_exact_host_and_no_forwarded_identity(self):
        foreign_host = {"host": "foreign.vercel.app", "x-forwarded-host": HOST, "x-forwarded-proto": "https"}
        self.assertEqual(self.browser.get(pilot.PILOT_HEALTH, headers=foreign_host).status_code, 404)
        forged = {"origin": ORIGIN, "x-vercel-user-id": SUB, "x-vercel-oidc-token": "fake",
                  "authorization": "Bearer fake", "x-vercel-protection-bypass": "fake"}
        self.assertFalse(self.browser.get(pilot.PILOT_STATUS, headers=forged).json()["authenticated"])
        self.assertEqual(self.browser.post(pilot.RESEARCH, json=BRIEF, headers=forged).status_code, 401)
        self.assertEqual(self.browser.post(pilot.LIVE, json=BRIEF, headers=forged).status_code, 401)
        self.assertEqual(self.provider_calls, [])

    def test_bootstrap_discloses_only_authenticated_subject(self):
        self.assertNotIn("subject", self.browser.get(pilot.PILOT_STATUS).json())
        self.authenticated()
        status = self.browser.get(pilot.PILOT_STATUS)
        self.assertTrue(status.json()["authenticated"])
        self.assertTrue(status.json()["approved"])
        self.assertEqual(status.json()["subject"], APPROVED)
        self.assertEqual(status.headers["cache-control"], "private, no-store")
        self.assertNotIn("subject", self.browser.get(pilot.API + "/session").json())
        off = pilot.create_app({**ENV, "NIBIRU_PILOT_BOOTSTRAP_SUB": "0"}, transport=httpx.MockTransport(self.provider))
        with TestClient(off, base_url=ORIGIN) as rotated:
            rotated.cookies.set(pilot.SESSION_COOKIE, self.browser.cookies.get(pilot.SESSION_COOKIE), domain=HOST, path="/")
            state = rotated.get(pilot.PILOT_STATUS).json()
            self.assertTrue(state["authenticated"])
            self.assertNotIn("subject", state)

    def test_state_wrong_other_browser_expired_and_replayed(self):
        self.login()
        with TestClient(self.app, base_url=ORIGIN, follow_redirects=False) as other:
            self.assertEqual(self.callback(other).status_code, 400)
        self.assertEqual(self.callback(state="X" * 43).status_code, 400)
        with patch.object(pilot.time, "time", return_value=time.time() + pilot.FLOW_TTL + 1):
            self.assertEqual(self.callback().status_code, 400)
        self.assertEqual(self.provider_calls, [])
        self.assertEqual(self.callback().status_code, 303)
        self.assertEqual(self.callback().status_code, 400)
        self.assertEqual(sum(call.url == pilot.TOKEN_URL for call in self.provider_calls), 1)

    def test_authorization_response_issuer_and_duplicates_fail_closed(self):
        self.login()
        self.assertEqual(self.callback(iss="https://elsewhere.example").status_code, 400)
        self.login()
        self.assertEqual(self.browser.get(pilot.CALLBACK, params=[
            ("state", self.pending["state"]), ("code", "a"), ("code", "b"),
        ]).status_code, 400)
        self.assertEqual(self.provider_calls, [])

    def test_id_token_rejects_wrong_nonce_audience_issuer_sub_signing_key_and_expiry(self):
        for mutation in (
            {"nonce": "wrong"}, {"aud": "foreign"}, {"iss": "https://elsewhere.example"},
            {"sub": None}, {"sub": "not:valid"}, {"exp": int(time.time()) - 1}, {"iat": int(time.time()) + 500},
        ):
            with self.subTest(mutation=mutation):
                self.token_claims = mutation
                self.login()
                self.assertEqual(self.callback().status_code, 400)
                self.assertFalse(self.browser.get(pilot.PILOT_STATUS).json()["authenticated"])
        self.token_claims = {}
        self.signing_key = FOREIGN_KEY
        self.login()
        self.assertEqual(self.callback().status_code, 400)

    def test_exact_allowlist_and_never_uses_legacy_brave_even_when_opted_in(self):
        with patch.object(pilot, "approved", return_value=False), patch("backend.discovery.discover_web", new_callable=AsyncMock) as brave:
            self.authenticated()
            hidden = self.browser.get(pilot.PILOT_STATUS).json()
            self.assertTrue(hidden["authenticated"])
            self.assertFalse(hidden["approved"])
            self.assertFalse(hidden["liveResearchAvailable"])
            self.assertEqual(self.search().status_code, 403)
            self.assertEqual(self.search(pilot.LIVE).status_code, 403)
            local = self.search(pilot.CATALOG)
            self.assertEqual(local.status_code, 200, local.text)
            self.assertEqual(local.json()["mode"], "catalog")
            brave.assert_not_awaited()

    def test_edge_only_mode_requires_bound_preview_and_cap_and_never_opens_writes(self):
        env = dict(ENV, NIBIRU_PILOT_EDGE_ONLY="1", NIBIRU_PILOT_BOOTSTRAP_SUB="0")
        with patch.dict(os.environ, {"NIBIRU_GEMINI_SUBJECTS": pilot.EDGE_SUBJECT}), \
                patch("backend.discovery.research_web", new_callable=AsyncMock) as provider, \
                TestClient(pilot.create_app(env, transport=httpx.MockTransport(self.provider)),
                           base_url=ORIGIN, follow_redirects=False) as client:
            provider.return_value = ResearchResult(answer="Dovadă sintetică", sources=[], suggestionsHtml="")
            self.assertTrue(client.get(pilot.API + "/session").json()["liveResearchAvailable"])
            self.assertEqual(client.get(pilot.API + "/login").headers["Location"], "/")
            self.assertEqual(client.get(pilot.CALLBACK).status_code, 404)
            self.assertEqual(client.get(pilot.PILOT_STATUS, headers={"Host": "other.vercel.app"}).status_code, 404)
            self.assertNotIn("subject", client.get(pilot.PILOT_STATUS).json())
            self.assertEqual(client.post(pilot.RESEARCH, json=BRIEF).status_code, 403)
            self.assertEqual(client.post(pilot.RESEARCH, json=BRIEF, headers={"origin": "https://other.invalid"}).status_code, 403)
            self.assertEqual(client.post("/api/v1/partners/offers", json=BRIEF).status_code, 404)
            self.assertEqual(client.post("/api/v1/partners/gmail/send", json=BRIEF).status_code, 404)
            for _ in range(4):
                self.assertEqual(self.search(browser=client).status_code, 200)
                self.assertEqual(provider.call_args.kwargs["subject"], pilot.EDGE_SUBJECT)
            self.assertEqual(self.search(browser=client).status_code, 429)
            self.assertEqual(provider.await_count, 4)
        self.assertFalse(self.provider_calls)
        for override in ({"VERCEL_ENV": "production"}, {"NIBIRU_PILOT_BOOTSTRAP_SUB": "1"}):
            with TestClient(pilot.create_app(dict(env, **override)), base_url=ORIGIN) as client:
                self.assertFalse(client.get(pilot.API + "/session").json()["liveResearchAvailable"])

    def test_authenticated_research_is_grounded_contract_only(self):
        self.authenticated()
        self.assertTrue(self.browser.get(pilot.API + "/session").json()["liveResearchAvailable"])
        with patch("backend.discovery.research_web", new_callable=AsyncMock) as provider:
            provider.return_value = ResearchResult(answer="Dovadă sintetică", sources=[], suggestionsHtml="")
            # POST endpoint requires exactly its canonical same-origin app request, not server- or query-derived identity.
            self.assertEqual(self.browser.post(pilot.RESEARCH, json=BRIEF).status_code, 403)
            self.assertEqual(self.browser.post(pilot.RESEARCH, json=BRIEF, headers={"origin": "https://evil.example"}).status_code, 403)
            self.assertEqual(self.browser.post(pilot.RESEARCH, json=BRIEF, headers={"origin": ORIGIN, "sec-fetch-site": "cross-site"}).status_code, 403)
            self.assertEqual(self.search(webResearch=False).status_code, 422)
            provider.assert_not_awaited()
            result = self.search()
            self.assertEqual(result.status_code, 200, result.text)
            provider.assert_awaited_once()
            self.assertEqual(provider.call_args.kwargs["subject"], APPROVED)
            self.assertNotIn("Eveniment exemplu", str(provider.call_args))
            self.assertEqual(result.headers["cache-control"], "private, no-store")

    def test_grounded_google_transport_has_no_catalog_fallback(self):
        self.authenticated()
        actual_provider_calls = []
        # Isolate existing in-process quotas without allowing any real outbound requests.
        with patch.object(discovery_gemini, "_started", deque()), patch.object(discovery_gemini, "_busy", False):
            def google(request):
                actual_provider_calls.append(str(request.url))
                self.assertEqual(str(request.url), discovery_gemini.API)
                payload = json.loads(request.content)
                self.assertEqual(payload["tools"], [{"type": "google_search"}])
                self.assertIs(payload["store"], False)
                self.assertNotIn("Eveniment exemplu", payload["input"])
                return httpx.Response(200, json={"status": "completed", "steps": [
                    {"type": "google_search_result", "result": [{"search_suggestions":
                     '<div><a href="https://www.google.com/search?q=fixture" target="_blank">Google Search</a></div>'}]},
                    {"type": "model_output", "content": [{"type": "text", "text": "Dovadă sintetică Google.",
                     "annotations": [{"type": "url_citation", "title": "Sursă de test",
                                      "url": "https://www.hackstage.ai"}]}]},
                ]})

            async def through_mock(**kwargs):
                return await discovery_gemini.research_web(
                    **kwargs, client_factory=lambda **_opts: httpx.AsyncClient(transport=httpx.MockTransport(google)),
                )

            with patch("backend.discovery.research_web", side_effect=through_mock):
                result = self.search()
                self.assertEqual(result.status_code, 200, result.text)
                data = result.json()
                self.assertEqual(data["answer"], "Dovadă sintetică Google.")
                self.assertEqual(data["sources"][0]["url"], "https://www.hackstage.ai")
                self.assertIn("Google Search", data["suggestionsHtml"])
                self.assertNotIn("partners", data)
                self.assertEqual(actual_provider_calls, [discovery_gemini.API])

    def test_fallback_home_is_explicit_only_and_uses_live_wikidata_content(self):
        from . import discovery_live
        from .test_discovery_live import BRIEF as LIVE_BRIEF, IDEA, response, row

        homes = self.browser.get("/")
        self.assertIn("Intră cu Vercel", homes.text)
        self.assertNotIn('id="search"', homes.text)
        self.authenticated()
        homepage = self.browser.get("/")
        self.assertIn('id="search"', homepage.text)
        self.assertIn("form-action 'none'", homepage.headers["content-security-policy"])
        self.assertIn("private, no-store", homepage.headers["cache-control"])

        calls = []

        def web(request: httpx.Request) -> httpx.Response:
            calls.append(str(request.url).split("?")[0])
            if calls[-1] == discovery_live.WDQS:
                return httpx.Response(200, json={"results": {"bindings": [row()]}})
            self.assertEqual(calls[-1], discovery_gemini.API)
            self.assertFalse(json.loads(request.content)["store"])
            return httpx.Response(200, json=response([IDEA]))

        with patch.object(discovery_live, "_client", lambda **kwargs: httpx.AsyncClient(
                transport=httpx.MockTransport(web), **kwargs)), patch.object(discovery_gemini, "_started", deque()), \
                patch.object(discovery_gemini, "_busy", False), patch.object(discovery_live, "_retry_until", 0):
            self.assertEqual(calls, [])
            result = self.search(pilot.LIVE, **LIVE_BRIEF)
            self.assertEqual(result.status_code, 200, result.text)
            self.assertEqual(result.json()["mode"], "live")
            self.assertEqual([x["id"] for x in result.json()["partners"]], ["wd-Q42907726"])
            self.assertEqual(calls, [discovery_live.WDQS, discovery_gemini.API])

    def test_logout_expiry_and_tampered_session(self):
        self.authenticated()
        with patch.object(pilot.time, "time", return_value=time.time() + 720):
            self.assertEqual(self.search().status_code, 401)
        self.assertEqual(self.browser.post(pilot.API + "/logout").status_code, 403)
        self.assertTrue(self.browser.get(pilot.PILOT_STATUS).json()["authenticated"])
        self.assertEqual(self.browser.post(pilot.API + "/logout", headers={"origin": ORIGIN}).status_code, 200)
        self.assertFalse(self.browser.get(pilot.PILOT_STATUS).json()["authenticated"])
        self.browser.cookies.set(pilot.SESSION_COOKIE, "fake-cookie", domain=HOST, path="/")
        self.assertEqual(self.search().status_code, 401)

    def test_no_write_routes_even_authenticated(self):
        self.authenticated()
        for path in ("/partners/offers", "/partners/watch", "/partners/gmail/send", "/teaser", "/draft"):
            self.assertEqual(self.browser.post(pilot.API + path, json={}).status_code, 404)
