"""Contract behavior through signed sessions, the actual offer routes and SQLite."""
import json
import os
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from starlette.middleware.sessions import SessionMiddleware

from .. import offers
from ..test_offers import BASE as OFFERS, DRAFT
from . import router
from .routes import PREFIX

MEMBERSHIP = {"owner": "festival", "colleague": "festival", "partner": "agency"}
TRACKING = {
    "status": "in_review",
    "responsible": "Echipa demo",
    "dueDate": "2027-01-20",
    "agreementType": "Parteneriat editorial (propus)",
    "obligations": [{
        "description": "Afișare pe scenă",
        "dueDate": "2027-01-15",
        "quantity": "60",
        "unit": "minute",
        "evidence": [
            {"description": "Captură fictivă A", "reference": "DEMO 00:00–30:10", "quantity": "30.17"},
            {"description": "Captură fictivă B", "reference": "DEMO 32:00–49:50", "quantity": "17.83"},
        ],
    }],
    "rights": [{
        "holder": "Studio fictiv",
        "document": "REF-DEMO-001",
        "uses": "Afișare pe scenă",
        "territory": "România",
        "startDate": "2027-01-10",
        "endDate": "2027-01-15",
    }],
}


class ContractTests(unittest.TestCase):
    def setUp(self):
        state = tempfile.TemporaryDirectory()
        self.addCleanup(state.cleanup)
        self.db_path = Path(state.name) / "offers.sqlite3"
        env = patch.dict(os.environ, {
            "AUTH_DISABLED": "false",
            "NIBIRU_OFFERS_DB": str(self.db_path),
            "NIBIRU_CONTRACT_ORGANIZATIONS": json.dumps(MEMBERSHIP),
        })
        env.start()
        self.addCleanup(env.stop)
        app = FastAPI()
        app.include_router(offers.router)
        app.include_router(router)
        app.add_middleware(SessionMiddleware, secret_key="test-key")

        @app.post("/fixture/{subject}")
        def session(subject: str, request: Request):
            request.session["sub"] = subject
            return {}

        self.app = app
        self.owner = self.client("owner")
        self.recipient = self.client()

    def client(self, subject=None):
        client = TestClient(self.app)
        self.addCleanup(client.close)
        if subject:
            self.assertEqual(client.post("/fixture/" + subject).status_code, 200)
        return client

    def offer(self, **fields):
        response = self.owner.post(OFFERS, json={**DRAFT, **fields})
        self.assertEqual(response.status_code, 201, response.text)
        return response.json()

    def reply(self, offer, action):
        return self.recipient.post(OFFERS + "/reply/" + offer["recipientToken"],
                                   json={"action": action, "note": "Mesaj fictiv."})

    def request(self, token, client=None):
        return (client or self.owner).post(PREFIX + "/requests", json={"ownerToken": token})

    def create_contract(self):
        offer = self.offer()
        self.assertEqual(self.reply(offer, "interested").status_code, 200)
        response = self.request(offer["ownerToken"])
        self.assertEqual(response.status_code, 201, response.text)
        return offer, response.json()

    def test_require_interest_and_only_create_a_request(self):
        for action in (None, "declined", "counter"):
            with self.subTest(action=action):
                offer = self.offer()
                if action:
                    self.assertEqual(self.reply(offer, action).status_code, 200)
                self.assertEqual(self.request(offer["ownerToken"]).status_code, 409)

        offer, contract = self.create_contract()
        self.assertEqual(contract["version"], 1)
        self.assertEqual(contract["data"]["status"], "requested")
        self.assertIsNone(contract["data"]["agreementType"])
        self.assertEqual(contract["legalReview"], "pending")
        repeated = self.request(offer["ownerToken"])
        self.assertEqual(repeated.status_code, 200)
        self.assertEqual(repeated.json(), contract)
        self.assertEqual(repeated.headers["cache-control"], "no-store, private")
        public = self.recipient.get(OFFERS + "/reply/" + offer["recipientToken"])
        self.assertEqual(public.json()["status"], "interested")
        for private in (contract["id"], contract["opportunityId"], contract["offerVersion"]["id"]):
            self.assertNotIn(private, public.text)
        for token in offer["ownerToken"], offer["recipientToken"]:
            self.assertNotIn(token.encode(), self.db_path.read_bytes())

    def test_exact_offer_revision_survives_later_counteroffer(self):
        original = self.offer(deliverables="Condițiile inițiale")
        self.assertEqual(self.reply(original, "counter").status_code, 200)
        second = self.owner.post(OFFERS + "/revisions", json={
            "ownerToken": original["ownerToken"], "activation": DRAFT["activation"],
            "cashAmount": 300, "deliverables": "60 de minute de afișare",
        })
        self.assertEqual(second.status_code, 201, second.text)
        agreed = second.json()
        interest = self.reply(agreed, "interested").json()
        record = self.request(agreed["ownerToken"]).json()
        self.assertEqual(record["opportunityId"], self.owner.get(OFFERS + "/inbox").json()["offers"][0]["id"])
        self.assertEqual(record["offerVersion"]["number"], 2)
        self.assertEqual(record["offerVersion"]["terms"], interest["offer"])
        self.assertEqual(record["offerVersion"]["interestConfirmedAt"], interest["response"]["createdAt"])
        self.assertEqual(self.reply(agreed, "counter").status_code, 409)

        # Connect treats interest as terminal today. Simulate a future
        # negotiation continuing on a new version of this same opportunity.
        with offers._db() as db:
            later = offers._insert_offer(db, offers.OfferDraft.model_validate({
                **DRAFT, "cashAmount": 500, "deliverables": "90 de minute în contrapropunere",
            }), "user:owner")
            db.execute("INSERT INTO offer_revisions VALUES (?, ?, ?)", tuple(
                offers._digest(token["ownerToken"]) for token in (agreed, later, original)
            ))
        self.assertEqual(self.reply(later, "counter").status_code, 200)
        self.assertEqual(self.request(later["ownerToken"]).status_code, 409)
        next_offer = self.owner.post(OFFERS + "/revisions", json={
            "ownerToken": later["ownerToken"], "activation": DRAFT["activation"],
            "cashAmount": 450, "deliverables": "75 de minute într-o ofertă nouă",
        })
        self.assertEqual(next_offer.status_code, 201, next_offer.text)
        self.assertEqual(self.reply(next_offer.json(), "interested").status_code, 200)
        self.assertEqual(self.request(next_offer.json()["ownerToken"]).status_code, 409)
        self.assertEqual(self.request(agreed["ownerToken"]).json(), record)
        self.assertEqual(self.owner.get(PREFIX + "/opportunities/" + record["opportunityId"]).json(), record)

    def test_keeps_history_and_reports_unverified_quantities(self):
        _, initial = self.create_contract()
        versions = PREFIX + "/" + initial["id"] + "/versions"
        changed = self.owner.post(versions, json={"baseVersion": 1, "data": TRACKING})
        self.assertEqual(changed.status_code, 201, changed.text)
        current = changed.json()
        self.assertEqual(current["version"], 2)
        self.assertEqual(current["offerVersion"], initial["offerVersion"])
        self.assertEqual(current["data"]["rights"], TRACKING["rights"])
        coverage = current["data"]["obligations"][0]
        self.assertEqual((coverage["verified"], coverage["unverified"]), ("48.00", "12.00"))
        self.assertNotIn("undelivered", coverage)
        self.assertEqual(self.owner.get(versions + "/1").json(), initial)

        without_evidence = deepcopy(TRACKING)
        without_evidence["obligations"][0]["evidence"] = []
        latest = self.owner.post(versions, json={"baseVersion": 2, "data": without_evidence}).json()
        coverage = latest["data"]["obligations"][0]
        self.assertEqual((coverage["verified"], coverage["unverified"]), ("0", "60"))
        self.assertEqual(self.owner.get(versions + "/2").json(), current)

    def test_requires_membership_and_scopes_all_contract_routes(self):
        offer, record = self.create_contract()
        opportunity = PREFIX + "/opportunities/" + record["opportunityId"]
        versions = PREFIX + "/" + record["id"] + "/versions"
        colleague = self.client("colleague")
        outsider = self.client("partner")
        unmapped = self.client("unmapped")
        change = {"baseVersion": 1, "data": TRACKING}

        self.assertEqual(colleague.get(opportunity).json(), record)
        self.assertEqual(colleague.post(versions, json=change).status_code, 201)
        for actor, status in ((self.recipient, 401), (unmapped, 403), (outsider, 404)):
            with self.subTest(status=status):
                self.assertEqual(actor.get(opportunity, headers={"x-organization-id": "festival"}).status_code, status)
                self.assertEqual(actor.get(versions + "/1").status_code, status)
                self.assertEqual(actor.post(versions, json=change).status_code, status)
                self.assertEqual(self.request(offer["ownerToken"], actor).status_code, status)
        self.assertEqual(self.request(offer["ownerToken"], colleague).status_code, 404)
        self.assertEqual(self.request(offer["recipientToken"]).status_code, 404)
        self.assertEqual(self.owner.get(opportunity, headers={"sec-fetch-site": "cross-site"}).status_code, 403)
        self.assertEqual(self.owner.post(versions, json=change, headers={"origin": "https://other.invalid"}).status_code, 403)

        with patch.dict(os.environ, {"NIBIRU_CONTRACT_ORGANIZATIONS": json.dumps({"owner": "agency"})}):
            self.assertEqual(self.owner.get(opportunity).status_code, 404)
            self.assertEqual(self.request(offer["ownerToken"]).status_code, 404)
        for config in ({"AUTH_DISABLED": "true"}, {"NIBIRU_CONTRACT_ORGANIZATIONS": "invalid"}):
            with patch.dict(os.environ, config):
                self.assertEqual(self.owner.get(opportunity).status_code, 403)

    def test_concurrent_requests_and_updates_are_consistent(self):
        offer = self.offer()
        self.assertEqual(self.reply(offer, "interested").status_code, 200)
        actors = (self.owner, self.client("owner"))
        with ThreadPoolExecutor(max_workers=2) as pool:
            created = list(pool.map(lambda actor: self.request(offer["ownerToken"], actor), actors))
        self.assertEqual(sorted(result.status_code for result in created), [200, 201])
        self.assertEqual(created[0].json(), created[1].json())
        initial = created[0].json()
        versions = PREFIX + "/" + initial["id"] + "/versions"

        def edit(pair):
            index, actor = pair
            data = {**TRACKING, "responsible": "Echipa " + str(index)}
            return actor.post(versions, json={"baseVersion": 1, "data": data})

        with ThreadPoolExecutor(max_workers=2) as pool:
            updated = list(pool.map(edit, enumerate(actors)))
        self.assertEqual(sorted(result.status_code for result in updated), [201, 409])
        winner = next((index, actor) for index, actor in enumerate(actors) if updated[index].status_code == 201)
        self.assertEqual(edit(winner).status_code, 200)
        self.assertEqual(self.owner.get(versions + "/1").json(), initial)
        self.assertEqual(self.owner.get(versions + "/3").status_code, 404)

    def test_rejects_signed_state_and_invalid_rights_or_evidence(self):
        _, contract = self.create_contract()
        versions = PREFIX + "/" + contract["id"] + "/versions"
        invalid = [{"status": "signed"}, {"legalReview": "approved"}]
        reversed_period = deepcopy(TRACKING["rights"])
        reversed_period[0]["endDate"] = "2026-01-01"
        invalid.append({"rights": reversed_period})
        duplicated = deepcopy(TRACKING["obligations"])
        duplicated[0]["evidence"].append(duplicated[0]["evidence"][0])
        invalid.append({"obligations": duplicated})
        negative = deepcopy(TRACKING["obligations"])
        negative[0]["evidence"][0]["quantity"] = "-1"
        invalid.append({"obligations": negative})
        for case in invalid:
            with self.subTest(case=case):
                response = self.owner.post(versions, json={"baseVersion": 1, "data": {**TRACKING, **case}})
                self.assertEqual(response.status_code, 422)
        self.assertEqual(self.owner.get(versions + "/2").status_code, 404)
