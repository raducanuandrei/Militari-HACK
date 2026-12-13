"""Disposable local QA only. Never serve this fixture to other computers."""
import json
import os
import secrets
import sys
import tempfile
from base64 import b64encode
from pathlib import Path
from urllib.parse import urlsplit

import uvicorn
from fastapi import Request
from fastapi.responses import JSONResponse
from itsdangerous import TimestampSigner

if __name__ != '__main__':
    raise RuntimeError('Test fixture can only be run directly.')

root = Path(os.environ['SYNQ_TEST_SESSION_DIR']).resolve()
root.mkdir(mode=0o700, parents=True, exist_ok=True)
if any(root.iterdir()):
    raise SystemExit('Choose a new, empty SYNQ_TEST_SESSION_DIR.')
origin = urlsplit(os.environ['SYNQ_TEST_ORIGIN'])
if origin.scheme != 'https' or origin.hostname != '127.0.0.1' or not origin.port:
    raise SystemExit('Only HTTPS on 127.0.0.1 is allowed.')

for key in list(os.environ):
    if any(fragment in key for fragment in ('GEMINI', 'GOOGLE_API_KEY', 'LLM_', 'GMAIL_', 'SMTP_', 'MEDIA_URL', 'SYNQ_STRIPE')):
        del os.environ[key]
with tempfile.TemporaryDirectory() as state:
    secret = secrets.token_hex(32)
    # dotenv must never load production keys or hosted storage into a disposable fixture.
    os.environ.update(PYTHON_DOTENV_DISABLED='1', TURSO_DATABASE_URL='', TURSO_AUTH_TOKEN='', VERCEL='',
        CONNECT_DB=str(Path(state) / 'test.db'), NIBIRU_CONTRACT_ORGANIZATIONS='{}', SYNQ_VERIFIED_PARTNERS='{}',
        AUTH_DISABLED='true' if os.getenv('SYNQ_TEST_DEMO') == '1' else 'false',
        AUTH0_DOMAIN='example.invalid', AUTH0_CLIENT_ID='local-fixture',
        AUTH0_CLIENT_SECRET='local-fixture', SESSION_SECRET=secret, NIBIRU_OFFERS_DB=str(Path(state) / 'test.db'),
        NIBIRU_ENABLE_GEMINI='0', NIBIRU_ENABLE_GMAIL='0', SYNQ_STRIPE_MODE='off', LLM_URL='', MEDIA_URL='', SMTP_HOST='')
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from backend.main import app
    from backend.account_profile import register_listing_invitation

    @app.middleware('http')
    async def disable_external(request: Request, call_next):
        if request.url.path.startswith('/api/') and any(part in request.url.path for part in (
            '/research', '/live', '/login', '/callback', '/gmail', '/teaser', '/email', '/stripe', '/billing/checkout', '/billing/portal', '/billing/sync',
        )):
            return JSONResponse({'fixture': 'external provider intentionally disabled'}, status_code=503)
        return await call_next(request)

    if os.getenv('SYNQ_TEST_PARTNERS') == '1':
        from partner_sandbox import install
        install(app, Path(state) / 'test.db')

    for role in ('brand', 'artist', 'wrong-account', 'new-ro', 'new-en', 'onboarding-artist', 'onboarding-festival'):
        session = {'sub': 'auth0|synthetic-synq-' + role, 'user': 'SYNQ QA ' + role}
        if role.startswith('new-') and os.environ['AUTH_DISABLED'] == 'false':
            register_listing_invitation(session['sub'])
        file = root / role
        fd = os.open(file, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        with os.fdopen(fd, 'w') as stream:
            stream.write(TimestampSigner(secret).sign(b64encode(json.dumps(session).encode())).decode())
    uvicorn.run(app, host='127.0.0.1', port=origin.port, access_log=False,
        ssl_keyfile=os.environ['SYNQ_TEST_TLS_KEY'], ssl_certfile=os.environ['SYNQ_TEST_TLS_CERT'])
