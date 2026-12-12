"""Isolated Vercel Preview runtime: catalog and authorized research only."""
from __future__ import annotations

import os
import re
import secrets
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Mapping

import httpx
from authlib.integrations.base_client import OAuthError
from authlib.integrations.starlette_client import OAuth
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from joserfc.errors import JoseError
from starlette.middleware.sessions import SessionMiddleware

from .discovery import (
    DiscoveryResult, EventBrief, ResearchResult, discover, research,
)
from .discovery_live import LiveResult, live, live_available
from .pilot_page import page

ISSUER = "https://vercel.com"
AUTHORIZE_URL = ISSUER + "/oauth/authorize"
TOKEN_URL = "https://api.vercel.com/login/oauth/token"
JWKS_URL = ISSUER + "/.well-known/jwks"
API = "/api/v1"
SESSION_COOKIE = "__Host-nibiru-vercel-pilot"
PILOT_HEALTH = API + "/pilot/health"
PILOT_STATUS = API + "/pilot/status"
EDGE_SUBJECT = "preview:vercel-protected"
AUTH_TTL = 1800
FLOW_TTL = 600
HOSTNAME = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.vercel\.app")
SUBJECT = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,127}")
NONCE = re.compile(r"[A-Za-z0-9_-]{43}")
CALLBACK = API + "/callback"
CATALOG = API + "/partners/discover"
RESEARCH = API + "/partners/research"
LIVE = API + "/partners/live"


@dataclass(frozen=True)
class Settings:
    origin: str
    host: str
    client_id: str
    client_secret: str
    cookie_secret: str
    bootstrap: bool

    @property
    def callback(self) -> str:
        return self.origin + CALLBACK


def read_config(env: Mapping[str, str]) -> Settings | None:
    if (
        env.get("VERCEL") != "1"
        or env.get("VERCEL_ENV") != "preview"
        or env.get("NIBIRU_ENABLE_VERCEL_PILOT") != "1"
        or env.get("AUTH_DISABLED", "false").lower() == "true"
    ):
        return None
    origin = env.get("NIBIRU_PILOT_ORIGIN", "").strip()
    host = origin.removeprefix("https://")
    preview_hosts = {
        env.get("VERCEL_URL", "").strip().lower(),
        env.get("VERCEL_BRANCH_URL", "").strip().lower(),
    }
    # CLI/API deployments have no Git branch URL. Recognize only the exact
    # configured project/team alias paired with Vercel's generated runtime host.
    project = env.get("NIBIRU_PILOT_PROJECT_SLUG", "")
    team = env.get("NIBIRU_PILOT_TEAM_SLUG", "")
    generated = env.get("VERCEL_URL", "").strip().lower()
    if (
        re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", project)
        and re.fullmatch(r"[a-z0-9][a-z0-9-]{0,62}", team)
        and re.fullmatch(fr"{re.escape(project)}-[a-z0-9]{{7,16}}-{re.escape(team)}\.vercel\.app", generated)
    ):
        preview_hosts.add(f"{project}-{team}.vercel.app")
    if (
        not origin.startswith("https://") or not HOSTNAME.fullmatch(host)
        or host not in preview_hosts
        or host == env.get("VERCEL_PROJECT_PRODUCTION_URL", "").strip().lower()
    ):
        return None
    client_id = env.get("NIBIRU_VERCEL_CLIENT_ID", "").strip()
    client_secret = env.get("NIBIRU_VERCEL_CLIENT_SECRET", "").strip()
    cookie_secret = env.get("NIBIRU_PILOT_SESSION_SECRET", "").strip()
    if not client_id or not client_secret or len(cookie_secret) < 32 or cookie_secret == client_secret:
        return None
    return Settings(origin, host, client_id, client_secret, cookie_secret, env.get("NIBIRU_PILOT_BOOTSTRAP_SUB") == "1")


def oauth_client(settings: Settings, transport: httpx.AsyncBaseTransport | None):
    manager = OAuth()
    client_kwargs: dict = {
        "scope": "openid", "timeout": 12.0, "follow_redirects": False,
        "token_endpoint_auth_method": "client_secret_basic", "code_challenge_method": "S256",
    }
    if transport is not None:
        client_kwargs["transport"] = transport
    return manager.register(
        "vercel", client_id=settings.client_id, client_secret=settings.client_secret,
        authorize_url=AUTHORIZE_URL, access_token_url=TOKEN_URL, jwks_uri=JWKS_URL, issuer=ISSUER,
        id_token_signing_alg_values_supported=["RS256"], client_kwargs=client_kwargs,
    )


def current_subject(request: Request) -> str | None:
    session = request.scope.get("session") or {}
    subject, deadline = session.get("sub"), session.get("auth_until")
    if (
        isinstance(subject, str) and subject.startswith("vercel:") and SUBJECT.fullmatch(subject[7:])
        and type(deadline) is int and deadline > int(time.time())
    ):
        return subject
    return None


def approved(subject: str | None) -> bool:
    values = os.getenv("NIBIRU_GEMINI_SUBJECTS", "")
    return bool(subject and subject in {value.strip() for value in values.split(",")})


def plain(data: dict, status: int = 200) -> JSONResponse:
    return JSONResponse(data, status_code=status, headers={
        "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff", "X-Robots-Tag": "noindex, nofollow",
    })


def create_app(
    env: Mapping[str, str] | None = None,
    *, transport: httpx.AsyncBaseTransport | None = None, dist: Path | None = None,
) -> FastAPI:
    runtime_env = os.environ if env is None else env
    settings = read_config(runtime_env)
    # Optional only on a Preview whose exact alias and every dynamic URL are
    # already protected by Vercel Deployment Protection. No caller-supplied
    # identity is trusted and this scope can never open write-capable APIs.
    edge_gate = bool(settings and runtime_env.get("NIBIRU_PILOT_EDGE_ONLY") == "1"
                     and runtime_env.get("VERCEL_ENV") == "preview"
                     and not settings.bootstrap)
    app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
    edge_started = 0

    def viewer(request: Request) -> str | None:
        return EDGE_SUBJECT if edge_gate else current_subject(request)
    has_dist = dist is not None and (dist / "index.html").is_file()

    @app.get(PILOT_HEALTH)
    def health():
        # This is configuration readiness, not a Google/Vercel provider health probe.
        return plain({"service": "research-pilot", "configured": settings is not None})

    if settings is None:
        @app.get("/")
        def unavailable_home():
            return page(configured=False, signed_in=False, allowed=False, live_ready=False)

        @app.get(PILOT_STATUS)
        @app.get(API + "/session")
        def unavailable():
            return plain({"configured": False, "mode": "login", "preview": True, "readOnly": True,
                          "authenticated": False, "liveResearchAvailable": False})
        return app

    client = oauth_client(settings, transport)

    @app.middleware("http")
    async def gate(request: Request, call_next):
        if request.headers.getlist("host") != [settings.host]:
            return plain({"detail": "Folosește adresa oficială a Preview-ului."}, 404)
        # Platform runtime marks this canonical host as Preview. Do not read forwarded
        # identity/host headers from the request; use one configured HTTPS origin.
        request.scope["scheme"] = "https"
        response = await call_next(request)
        if request.url.path.startswith("/api/") or response.headers.get("content-type", "").startswith("text/html"):
            response.headers["Cache-Control"] = "private, no-store"
            response.headers["Referrer-Policy"] = "no-referrer"
            response.headers["X-Robots-Tag"] = "noindex, nofollow"
            response.headers["X-Content-Type-Options"] = "nosniff"
        return response

    app.add_middleware(
        SessionMiddleware, secret_key=settings.cookie_secret, session_cookie=SESSION_COOKIE,
        https_only=True, same_site="lax", max_age=AUTH_TTL, path="/",
    )

    def require_catalog(request: Request) -> str:
        identity = viewer(request)
        if identity is None:
            raise HTTPException(401, "Autentificare Vercel necesară.")
        if request.headers.getlist("origin") != [settings.origin] or request.headers.get("sec-fetch-site", "same-origin") != "same-origin":
            raise HTTPException(403, "Cerere din altă origine.")
        raw_length = request.headers.get("content-length", "")
        if raw_length and (not raw_length.isascii() or not raw_length.isdecimal() or len(raw_length) > 5 or int(raw_length) > 32_768):
            raise HTTPException(413, "Brief prea lung.")
        if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
            raise HTTPException(415, "Format JSON necesar.")
        if edge_gate:
            request.session["sub"] = EDGE_SUBJECT
        return identity

    async def require_research(identity: str = Depends(require_catalog)) -> None:
        nonlocal edge_started
        if not approved(identity):
            raise HTTPException(403, "Cercetarea nu este autorizată în acest pilot.")
        if edge_gate:
            # One owner behind Vercel's gate; no cross-process guarantee.
            if not live_available(identity):
                raise HTTPException(503, "Cercetarea pilot nu este activă.")
            if edge_started >= 4:
                raise HTTPException(429, "Au fost folosite încercările din această instanță a pilotului.")
            edge_started += 1

    @app.get(API + "/session")
    def session(request: Request):
        identity = viewer(request)
        return plain({
            "configured": True, "mode": "user" if identity else "login",
            "name": "", "preview": not bool(identity and approved(identity)), "readOnly": True,
            "authenticated": bool(identity), "liveResearchAvailable": live_available(identity) if approved(identity) else False,
        })

    @app.get(PILOT_STATUS)
    def status(request: Request):
        identity = viewer(request)
        data = {"configured": True, "authenticated": bool(identity),
                "approved": approved(identity), "liveResearchAvailable": live_available(identity) if approved(identity) else False}
        if identity and settings.bootstrap:
            data["subject"] = identity
        return plain(data)

    @app.get(API + "/login")
    async def login(request: Request):
        if edge_gate:
            return RedirectResponse("/", status_code=303)
        if request.headers.get("sec-fetch-site") == "cross-site":
            return plain({"detail": "Deschide Preview-ul pentru a te autentifica."}, 403)
        nonce, state = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
        verifier = secrets.token_urlsafe(48)
        result = await client.create_authorization_url(
            settings.callback, state=state, nonce=nonce, code_verifier=verifier, response_type="code",
        )
        request.session.clear()
        request.session["oidc_flow"] = {"state": state, "nonce": nonce, "verifier": verifier,
                                        "until": int(time.time()) + FLOW_TTL}
        return RedirectResponse(result["url"], status_code=303)

    @app.get(CALLBACK)
    async def callback(request: Request):
        if edge_gate:
            return plain({"detail": "Folosește adresa oficială a Preview-ului."}, 404)
        flow = request.session.get("oidc_flow")
        states = request.query_params.getlist("state")
        if (
            not isinstance(flow, dict) or type(flow.get("until")) is not int or flow["until"] <= int(time.time())
            or len(states) != 1 or not NONCE.fullmatch(states[0])
            or not isinstance(flow.get("state"), str) or not secrets.compare_digest(states[0], flow["state"])
        ):
            return plain({"detail": "Autentificarea nu a putut fi confirmată."}, 400)
        request.session.clear()
        supplied_issuer = request.query_params.getlist("iss")
        codes = request.query_params.getlist("code")
        if (
            "error" in request.query_params or (supplied_issuer and supplied_issuer != [ISSUER])
            or len(codes) != 1 or not 1 <= len(codes[0]) <= 2048
        ):
            return plain({"detail": "Autentificarea nu a putut fi confirmată."}, 400)
        try:
            token = await client.fetch_access_token(
                code=codes[0], grant_type="authorization_code", redirect_uri=settings.callback,
                code_verifier=flow["verifier"],
            )
            identity = await client.parse_id_token(
                token, nonce=flow["nonce"], leeway=0, claims_options={
                    "iss": {"essential": True, "values": [ISSUER]},
                    "sub": {"essential": True},
                    "aud": {"essential": True},
                    "exp": {"essential": True},
                    "nonce": {"essential": True},
                },
            )
            if identity is None:
                raise ValueError("Missing ID token")
            subject, expiration = identity.get("sub"), identity.get("exp")
            if (
                identity.get("iss") != ISSUER
                or identity.get("aud") not in (settings.client_id, [settings.client_id])
                or not isinstance(subject, str) or not SUBJECT.fullmatch(subject)
                or type(expiration) is not int or expiration <= int(time.time())
            ):
                raise ValueError("Invalid identity")
        except (OAuthError, JoseError, httpx.HTTPError, KeyError, TypeError, ValueError):
            return plain({"detail": "Autentificarea nu a putut fi confirmată."}, 400)
        request.session["sub"] = f"vercel:{subject}"
        request.session["auth_until"] = min(expiration, int(time.time()) + AUTH_TTL)
        return RedirectResponse("/", status_code=303)

    @app.post(API + "/logout")
    def logout(request: Request):
        if request.headers.get("origin") != settings.origin:
            return plain({"detail": "Cerere din altă origine."}, 403)
        request.session.clear()
        return plain({"signedOut": True})

    @app.post(CATALOG, response_model=DiscoveryResult, dependencies=[Depends(require_catalog)])
    async def read_catalog(brief: EventBrief, request: Request, response: Response):
        # Existing reviewed catalog is Romanian; never imply another country is covered.
        if getattr(brief, "market", "RO") != "RO":
            raise HTTPException(422, "Catalogul verificat este disponibil doar pentru România.")
        # The legacy catalog can optionally call Brave. The pilot has Gemini routes only.
        return await discover(brief.model_copy(update={"webResearch": False}), request, response)

    # Explicit read-only allow-list; do not mount main, watch, offer, Gmail, or video render.
    # Media enrichment is read-only and already belongs to Live's verified Wikimedia path.
    app.add_api_route(RESEARCH, research, methods=["POST"], response_model=ResearchResult, dependencies=[Depends(require_research)])
    app.add_api_route(LIVE, live, methods=["POST"], response_model=LiveResult, dependencies=[Depends(require_research)])
    if has_dist:
        app.mount("/", StaticFiles(directory=dist, html=True), name="pilot-static")
    else:
        @app.get("/")
        def home(request: Request):
            identity = viewer(request)
            access = approved(identity)
            return page(configured=True, signed_in=bool(identity), allowed=access,
                        live_ready=access and live_available(identity))
    return app


build_dir = Path(__file__).resolve().parents[1] / "apps/web/dist"
app = create_app(dist=build_dir if (build_dir / "index.html").is_file() else None)
