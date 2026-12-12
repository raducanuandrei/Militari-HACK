import json
import os
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch, AsyncMock

import httpx
from authlib.integrations.base_client.errors import OAuthError
from fastapi.responses import RedirectResponse
from starlette.requests import Request

with patch.dict(os.environ, {"AUTH_DISABLED": "true"}):
    from . import main
    from .account_profile import CREATED_AT_CLAIM
    from .main import app


class ApiTest(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")

    async def asyncTearDown(self):
        await self.client.aclose()

    async def test_demo(self):
        result = await self.client.get("/api/v1/session")
        self.assertEqual(result.json()["mode"], "demo")
        with patch.dict(os.environ, {"LLM_API_KEY": ""}):
            result = await self.client.post("/api/v1/brief/extract", json={"text": "Demo"})
            self.assertEqual(result.status_code, 503)

    async def test_auth0_callback_distinguishes_signup_from_existing_login(self):
        auth0 = SimpleNamespace(authorize_redirect=AsyncMock(), authorize_access_token=AsyncMock())
        clock = SimpleNamespace(time=lambda: 1767225600)
        with tempfile.TemporaryDirectory() as state, patch.object(main, "demo", False), \
                patch.object(main, "oauth", SimpleNamespace(auth0=auth0), create=True), \
                patch.object(main, "time", clock), patch.dict(os.environ, {
                    "AUTH_DISABLED": "false", "AUTH0_CALLBACK": "https://testserver/api/v1/callback",
                    "NIBIRU_OFFERS_DB": str(Path(state) / "fixture.sqlite3")}):
            for subject, timestamp, expected in [
                ("existing", "2024-01-01T00:00:00Z", False),
                ("no-signal", None, False),
                ("new", "2026-01-01T00:00:01.000Z", True),
            ]:
                request = Request({"type": "http", "session": {}})
                clock.time = lambda: 1767225600
                await main.login(request)
                identity = {"sub": subject, "nickname": "Test"}
                if timestamp:
                    identity[CREATED_AT_CLAIM] = timestamp
                auth0.authorize_access_token.return_value = {"userinfo": identity}
                clock.time = lambda: 1767225605
                await main.callback(request)
                self.assertNotIn("login_started_at", request.session)
                self.assertEqual(main.session(request)["listingInvitationPending"], expected)

    async def test_model_output(self):
        brief = dict(brandName="Nordic Spark", category="functional_beverage", budgetEur=5000,
                     dateFrom="2027-03-20", dateTo="2027-03-22", adultOnlyProduct=False,
                     wantsExclusivity=True, rights="paid90", status="ELIGIBLE")
        with patch.dict(os.environ, {"LLM_API_KEY":"test", "LLM_URL":"https://example.invalid", "LLM_MODEL":"test"}), \
             patch("backend.main.httpx.AsyncClient") as factory:
            post = AsyncMock()
            factory.return_value.__aenter__.return_value.post = post
            for budget in (5000, -1):
                brief["budgetEur"] = budget
                payload = json.dumps({"brief": brief, "reasons": {"brandName": "Nordic Spark"}})
                post.return_value = httpx.Response(200, request=httpx.Request("POST", "https://example.invalid"),
                    json={"choices":[{"message":{"content":payload}}]})
                response = await self.client.post("/api/v1/brief/extract", json={"text":"Demo"})
                self.assertEqual(response.status_code, 200 if budget > 0 else 502)
                if budget > 0:
                    self.assertNotIn("status", response.json()["brief"])


    async def test_hosted_signup_login_and_oauth_return(self):
        with patch("backend.main.demo", False), patch.dict(os.environ, {"AUTH0_CALLBACK": "https://synq.example/api/v1/callback"}), \
             patch("backend.main.oauth", create=True) as provider:
            provider.auth0.authorize_redirect = AsyncMock(return_value=RedirectResponse("https://auth.example/authorize"))
            await self.client.get("/api/v1/login?mode=signup&lang=en")
            self.assertEqual(provider.auth0.authorize_redirect.await_args.kwargs, {"ui_locales": "en", "screen_hint": "signup"})
            await self.client.get("/api/v1/login?mode=login&lang=ro")
            self.assertEqual(provider.auth0.authorize_redirect.await_args.kwargs, {"ui_locales": "ro"})
            self.assertEqual((await self.client.get("/api/v1/login?lang=other")).status_code, 422)
            provider.auth0.authorize_access_token = AsyncMock(side_effect=OAuthError(error="access_denied"))
            cancelled = await self.client.get("/api/v1/callback")
            self.assertEqual(cancelled.headers["location"], "/?auth=failed")
            provider.auth0.authorize_access_token = AsyncMock(return_value={"userinfo": {"sub": "synthetic", "nickname": "Test SYNQ"}})
            completed = await self.client.get("/api/v1/callback")
            self.assertEqual(completed.headers["location"], "/?auth=complete#discover")
            session = await self.client.get("/api/v1/session")
            self.assertEqual(session.json()["mode"], "user")
            self.assertEqual(session.json()["name"], "Test SYNQ")

    async def test_only_the_stripe_post_webhook_is_public(self):
        env = {
            "AUTH_DISABLED": "false", "SYNQ_STRIPE_MODE": "test", "SYNQ_STRIPE_SECRET_KEY": "sk_test_example",
            "SYNQ_STRIPE_WEBHOOK_SECRET": "whsec_example", "SYNQ_BILLING_ORIGIN": "https://synq.example",
            "SYNQ_STRIPE_PRICE_MONTHLY": "price_samplemonth", "SYNQ_STRIPE_PRICE_ANNUAL": "price_sampleyear",
        }
        prefix = "/api/v1/partners/billing"
        with patch("backend.main.demo", False), patch.dict(os.environ, env):
            self.assertEqual((await self.client.get(prefix)).status_code, 401)
            self.assertEqual((await self.client.post(prefix + "/checkout", json={"interval": "month"})).status_code, 401)
            self.assertEqual((await self.client.get(prefix + "/webhook")).status_code, 401)
            result = await self.client.post(prefix + "/webhook", content=b"{}")
            self.assertEqual(result.status_code, 400)
            self.assertEqual(result.json()["detail"], "stripe_signature_required")
