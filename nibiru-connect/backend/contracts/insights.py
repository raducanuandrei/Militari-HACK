"""Private, read-only report inputs. Never infer delivery from evidence totals."""
import hashlib
import json
from collections import Counter
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import Field

from .. import finance, offers
from . import routes
from .models import ContractData, ContractModel, ContractRequest

router = APIRouter(prefix=routes.PREFIX + "/insights", route_class=offers.PrivateOfferRoute)


class Selection(ContractModel):
    offers: list[ContractRequest] = Field(min_length=1, max_length=10)


def _key(*parts: str) -> str:
    return hashlib.sha256(json.dumps(parts).encode()).hexdigest()[:32]


def _normalized(text: str) -> str:
    return " ".join(text.casefold().split())


def _private_row(db, scope: str, org: str, owner_token: str, has_ledger: bool) -> dict:
    offer = offers._owned(db, owner_token, scope)
    negotiation = offers._negotiation(db, offer)
    opportunity = negotiation["id"]
    revision = len(negotiation["priorVersions"]) + 1
    contract = db.execute(
        """SELECT * FROM partner_contracts WHERE organization_id = ?
           AND opportunity_id = ? AND offer_owner_digest = ?""",
        (org, opportunity, offer["owner_digest"]),
    ).fetchone()
    if not contract or negotiation["revised"] or offers._projection(offer)["status"] != "interested":
        raise routes._missing()
    snapshot = json.loads(contract["offer_snapshot"])
    if snapshot["number"] != revision:
        raise routes._missing()
    version = routes._version(db, contract["id"])
    data = ContractData.model_validate_json(version["data"])
    if data.status == "archived":
        raise routes._missing()

    # Contract rows currently have no immutable IDs. Use content keys stable
    # across reordering and evidence edits. Ambiguous siblings are not rankable.
    # A renamed line has a new identity and needs fresh owner review.
    items = []
    for line in data.obligations:
        item_id = _key(contract["id"], _normalized(line.description), _normalized(line.unit))
        proof = line.evidence[0] if len(line.evidence) == 1 else None
        items.append({
            "id": item_id, "description": line.description, "unit": line.unit,
            "quantity": str(line.quantity), "reference": proof.reference if proof else None,
            "eligible": bool(data.status == "in_review" and proof and proof.quantity >= line.quantity),
        })
    occurrences = Counter(item["id"] for item in items)
    for item in items:
        if occurrences[item["id"]] != 1:
            item["eligible"] = False

    # A recorded payment is an owner declaration, not provider settlement.
    # Ignore inbound payments, quoted amounts, agreements and prior revisions.
    expenses = []
    if has_ledger and snapshot["terms"].get("cashPayer") == "organizer":
        _, payments = finance._entries(db, (scope, opportunity))
        for payment in payments:
            if payment["revision"] == revision:
                expenses.append({
                    "id": _key(opportunity, payment["reference"]),
                    "day": payment["paidOn"], "centsEUR": payment["amountCents"],
                    "updatedAt": payment["recordedAt"].replace("+00:00", "Z"),
                })
    return {
        "opportunityId": opportunity, "offerVersion": revision,
        "title": snapshot["terms"]["title"], "partner": snapshot["terms"]["partnerName"],
        "contractId": contract["id"], "contractVersion": version["version"],
        "updatedAt": version["saved_at"].replace("+00:00", "Z"),
        "items": items, "expenses": expenses,
    }


@router.post("/snapshot")
def read_snapshot(body: Selection, request: Request, response: Response):
    org = routes._organization(request)
    scope = offers._owner_scope(request)
    response.headers["Vary"] = "Cookie"
    if len({item.ownerToken for item in body.offers}) != len(body.offers):
        raise HTTPException(422, "Duplicate opportunity")
    # Read all modules in one transaction. One invalid link rejects the whole
    # snapshot. An authenticated colleague in the same org is NOT the owner.
    with routes._db() as db:
        db.execute("BEGIN")
        has_ledger = db.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='finance_entries'"
        ).fetchone() is not None
        rows = [_private_row(db, scope, org, item.ownerToken, has_ledger) for item in body.offers]
    refs = Counter(_normalized(item["reference"]) for row in rows
                   for item in row["items"] if item["reference"])
    for row in rows:
        for item in row["items"]:
            if item["reference"] and refs[_normalized(item["reference"])] > 1:
                item["eligible"] = False
    return {"organizationId": org, "asOf": datetime.now(timezone.utc).isoformat(), "rows": rows}
