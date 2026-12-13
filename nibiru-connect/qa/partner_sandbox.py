"""Opt-in local-only Connect simulator. Not imported by the application."""
import json
import os
import re
import secrets
from pathlib import Path

from fastapi import Request
from fastapi.responses import JSONResponse

from backend import durable_db, member_connect as connect, member_deals as deals, member_directory as members, offers

# These names must keep the Demo suffix: the same identity appears in member search,
# the inbox and the negotiation. The venue is listed by its organiser (a brand).
PROFILES = {
    'artist': ('Mira Stelar Demo', 'artist', 'Live set · 45 min', 150_000),
    'brand': ('Riva Works Demo', 'brand', 'Co-branding · 30 zile / days', 250_000),
    'creator': ('Studio Pixel Demo', 'creator', '2 Reels + 3 Stories', 80_000),
    'festival': ('Atlas Parc Demo', 'brand', 'Stand · 4 m² · 2 zile / days', 180_000),
}


def install(app, disposable_database: Path):
    # Fail before any write, even if a workstation has a real .env.
    if (os.getenv('AUTH_DISABLED') != 'false' or durable_db.remote_config()
            or offers._db_path().resolve() != disposable_database.resolve()
            or disposable_database.exists()):
        raise RuntimeError('Partner samples require a new disposable signed-session database.')

    participants = {}
    ids = {}
    with connect._store(write=True) as db:
        for target, (name, role, service, fee) in PROFILES.items():
            owner = connect._account('auth0|synthetic-synq-demo-' + target, {})
            member = members.Member(name=name, role=role, service=service, feeCents=fee)
            published = members.publish(db, owner, owner, member, None)
            participants[published['partnerId']] = (owner, published)
            ids[target] = published['partnerId']

    @app.middleware('http')
    async def simulate(request: Request, call_next):
        response = await call_next(request)
        if response.status_code != 200 or not request.scope.get('session', {}).get('sub', '').startswith('auth0|synthetic-synq-'):
            return response
        # The regular signed-in directory and name search remain the only source
        # of member data. Do not infer sandbox identity from a display name.
        if request.url.path == connect.PREFIX + '/directory' and request.method == 'GET':
            response.headers['X-SYNQ-Test-Partners'] = json.dumps(ids)
            return response
        match = re.fullmatch(connect.PREFIX + r'/deals/([\w-]{20,64})', request.url.path)
        if not match or request.method != 'POST':
            return response
        thread_id = match.group(1)
        viewer = connect._account(request.scope['session']['sub'], {})
        # The real route has already verified the posting user, account, terms,
        # revision, nonce and permissions. Simulate only the fixture's reply.
        with connect._store(write=True) as db:
            thread = deals.thread_for(db, thread_id, viewer)
            known = participants.get(thread['partner'])
            if not known or thread['holder'] != known[0] or thread['author'] != viewer:
                return response
            owner, member = known
            state = deals.projection(db, thread_id, viewer)
            latest = state['versions'][-1]
            if state['acceptedVersion'] or not latest['mine'] or latest['version'] >= deals.MAX_VERSIONS:
                return response
            terms = latest['terms']
            # A deterministic halfway price, no automatic acceptance. Preserve
            # the marker in the accepted dossier and every contract export.
            terms['feeCents'] = (member['feeCents'] + terms['feeCents']) // 2
            terms['service'] = '[DEMO] ' + terms['service'].removeprefix('[DEMO] ')[:153]
            counter = deals.Action(viewer=owner, revision=member['revision'], requestId=secrets.token_urlsafe(24),
                                   action='propose', expectedVersion=latest['version'], terms=terms)
            deals.apply(db, thread_id, owner, counter, active=members.own(db, owner) == member)
            return JSONResponse(deals.projection(db, thread_id, viewer),
                                headers={'Cache-Control': 'private, no-store', 'Vary': 'Cookie'})
