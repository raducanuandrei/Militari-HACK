"""Owner-only, joined Connect/Contract/Finance snapshot."""
import json
import os
import unittest
from copy import deepcopy
from unittest.mock import patch

from .. import finance
from . import test_contracts as fixtures
from .routes import PREFIX

PATH = PREFIX + "/insights/snapshot"


class InsightsTests(unittest.TestCase):
    setUp = fixtures.ContractTests.setUp
    client = fixtures.ContractTests.client
    offer = fixtures.ContractTests.offer
    reply = fixtures.ContractTests.reply
    request = fixtures.ContractTests.request

    def snapshot(self, *tokens, client=None):
        return (client or self.owner).post(PATH, json={"offers": [{"ownerToken": t} for t in tokens]})

    def setup_contract(self, partner="A", payer="organizer"):
        first = self.offer(partnerName=partner, cashPayer=payer)
        self.assertEqual(self.reply(first, "interested").status_code, 200)
        token = first["ownerToken"]
        contract = self.request(token).json()
        return token, contract

    def update(self, contract, data, version=1):
        response = self.owner.post(PREFIX + "/" + contract["id"] + "/versions",
                                   json={"baseVersion": version, "data": data})
        self.assertEqual(response.status_code, 201, response.text)

    def test_owner_snapshot_is_not_an_org_ledger_or_public_projection(self):
        self.app.include_router(finance.router)
        one, contract = self.setup_contract()
        two, other = self.setup_contract("B", "partner")
        for token in (one, two):
            saved = self.owner.post(finance.FINANCE_PREFIX + "/payments", json={
                "ownerToken": token, "reference": "PRIVATE bank statement", "currency": "EUR",
                "amountCents": 12450, "paidOn": "2024-06-02",
            })
            self.assertEqual(saved.status_code, 200, saved.text)
        self.update(contract, fixtures.TRACKING)
        snap = self.snapshot(one, two)
        self.assertEqual(snap.status_code, 200, snap.text)
        self.assertEqual(snap.headers["cache-control"], "no-store, private")
        self.assertNotIn(one, snap.text)
        self.assertNotIn("PRIVATE", snap.text)
        self.assertNotIn("owner_digest", snap.text)
        a, b = snap.json()["rows"]
        self.assertEqual((a["opportunityId"], a["offerVersion"], a["contractVersion"]),
                         (contract["opportunityId"], 1, 2))
        self.assertEqual(a["expenses"][0]["centsEUR"], 12450)
        self.assertEqual(b["expenses"], [])
        self.assertEqual(b["opportunityId"], other["opportunityId"])
        self.assertFalse(a["items"][0]["eligible"])
        self.assertEqual(self.snapshot(one, one).status_code, 422)
        self.assertEqual(self.snapshot(one, "x"*43).status_code, 404)
        for sub, status in [(None, 401), ("colleague", 404), ("partner", 404), ("other", 403)]:
            failed = self.snapshot(one, client=self.client(sub))
            self.assertEqual(failed.status_code, status)
            self.assertNotIn("12450", failed.text)
        with patch.dict(os.environ, NIBIRU_CONTRACT_ORGANIZATIONS=json.dumps({"owner":"other"})):
            self.assertEqual(self.snapshot(one).status_code, 404)
        with patch.dict(os.environ, AUTH_DISABLED="true"):
            self.assertEqual(self.snapshot(one).status_code, 403)
        self.assertEqual(self.owner.post(PATH, headers={"Origin":"https://other.invalid"},
                                         json={"offers":[{"ownerToken":one}]}).status_code, 403)

    def test_no_sum_ambiguous_evidence_or_stale_approval(self):
        one, contract = self.setup_contract()
        two, other = self.setup_contract("B")
        data = deepcopy(fixtures.TRACKING)
        item = data["obligations"][0]
        item["evidence"][1]["quantity"] = "50"
        self.update(contract, data)
        first = self.snapshot(one).json()["rows"][0]
        self.assertFalse(first["items"][0]["eligible"])  # multiple references totalling > 60
        item["evidence"] = [{"reference": "FILE A", "description": "Recording", "quantity":"60"}]
        self.update(contract, data, 2)
        second = self.snapshot(one).json()["rows"][0]
        self.assertEqual(second["items"][0]["id"], first["items"][0]["id"])
        self.assertTrue(second["items"][0]["eligible"])
        self.assertNotIn("verified", second["items"][0])
        self.assertEqual(second["expenses"], [])
        item["evidence"][0]["reference"] = "file  a"
        self.update(other, data)
        self.assertFalse(any(row["items"][0]["eligible"] for row in self.snapshot(one,two).json()["rows"]))
        data["obligations"].append(deepcopy(item))
        data["obligations"][1]["evidence"][0]["reference"] = "B"
        self.update(contract, data, 3)
        self.assertFalse(any(row["eligible"] for row in self.snapshot(one).json()["rows"][0]["items"]))
        data["status"] = "archived"
        self.update(contract, data, 4)
        self.assertEqual(self.snapshot(one).status_code, 404)
