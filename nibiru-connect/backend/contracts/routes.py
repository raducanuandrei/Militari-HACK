"""Private contract records linked to an immutable offer version."""
import hashlib
import json
import os
import re
import secrets
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, HTTPException, Path, Request, Response

from .. import offers
from .models import ContractData, ContractRequest, ContractUpdate

PREFIX = "/api/v1/contracts"
router = APIRouter(prefix=PREFIX, route_class=offers.PrivateOfferRoute)
Organization = re.compile(r"[A-Za-z0-9][A-Za-z0-9._-]{0,127}")
OpportunityId = Annotated[str, Path(pattern=r"^offer-[a-f0-9]{32}$")]
ContractId = Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{32}$")]
Version = Annotated[int, Path(ge=1, le=2**63 - 1)]


def _organization(request: Request) -> str:
    if os.getenv("AUTH_DISABLED", "false").lower() == "true":
        raise HTTPException(403, "Contractele private necesită un cont de organizație.")
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site") == "cross-site" or (origin is not None and origin != str(request.base_url).rstrip("/")):
        raise HTTPException(403, "Cerere din altă origine.")
    subject = request.scope.get("session", {}).get("sub")
    if not isinstance(subject, str) or not subject.strip():
        raise HTTPException(401, "Autentificare necesară.")
    # Membership is provisioned server-side for authenticated subjects. Never use
    # a request header, submitted partner name, offer link or client-side role.
    try:
        membership = json.loads(os.getenv("NIBIRU_CONTRACT_ORGANIZATIONS", "{}"))
    except ValueError:
        membership = None
    organization = membership.get(subject) if isinstance(membership, dict) else None
    if not isinstance(organization, str) or not Organization.fullmatch(organization):
        raise HTTPException(403, "Contul nu are acces la contractele unei organizații.")
    return organization


@contextmanager
def _db():
    # Use the offers database to bind the request and its source under one lock.
    with offers._db() as db:
        db.execute("PRAGMA foreign_keys = ON")
        db.execute("""CREATE TABLE IF NOT EXISTS partner_contracts (
            id TEXT PRIMARY KEY NOT NULL,
            organization_id TEXT NOT NULL,
            opportunity_id TEXT UNIQUE NOT NULL,
            offer_owner_digest TEXT NOT NULL REFERENCES partner_offers(owner_digest),
            offer_snapshot TEXT NOT NULL
        )""")
        db.execute("""CREATE TABLE IF NOT EXISTS partner_contract_versions (
            contract_id TEXT NOT NULL REFERENCES partner_contracts(id),
            version INTEGER NOT NULL,
            saved_at TEXT NOT NULL,
            data TEXT NOT NULL,
            PRIMARY KEY (contract_id, version)
        )""")
        yield db


def _missing():
    return HTTPException(404, "Contractul nu este disponibil.")


def _contract(db, organization: str, contract_id: str):
    row = db.execute(
        "SELECT * FROM partner_contracts WHERE id = ? AND organization_id = ?",
        (contract_id, organization),
    ).fetchone()
    if row is None:
        raise _missing()
    return row


def _version(db, contract_id: str, version: int | None = None):
    if version is None:
        row = db.execute(
            """SELECT * FROM partner_contract_versions WHERE contract_id = ?
               ORDER BY version DESC LIMIT 1""", (contract_id,),
        ).fetchone()
    else:
        row = db.execute(
            "SELECT * FROM partner_contract_versions WHERE contract_id = ? AND version = ?",
            (contract_id, version),
        ).fetchone()
    if row is None:
        raise _missing()
    return row


def _save(db, contract_id: str, version: int, data: ContractData):
    db.execute(
        """INSERT INTO partner_contract_versions (contract_id, version, saved_at, data)
           VALUES (?, ?, ?, ?)""",
        (contract_id, version, datetime.now(timezone.utc).isoformat(), data.model_dump_json()),
    )


def _projection(contract, revision) -> dict:
    data = ContractData.model_validate_json(revision["data"])
    return {
        "id": contract["id"],
        "opportunityId": contract["opportunity_id"],
        "offerVersion": json.loads(contract["offer_snapshot"]),
        "version": revision["version"],
        "savedAt": revision["saved_at"],
        "legalReview": "pending",
        "data": {
            **data.model_dump(mode="json", exclude={"obligations"}),
            "obligations": [item.reported() for item in data.obligations],
        },
    }


@router.post("/requests", status_code=201)
def request_contract(body: ContractRequest, request: Request, response: Response):
    organization = _organization(request)
    with _db() as db:
        db.execute("BEGIN IMMEDIATE")
        offer = offers._owned(db, body.ownerToken, offers._owner_scope(request))
        source = offers._projection(offer)
        negotiation = offers._negotiation(db, offer)
        if source["status"] != "interested":
            raise HTTPException(409, "Contractul se solicită după confirmarea interesului pentru această versiune.")
        opportunity = negotiation["id"]
        existing = db.execute(
            "SELECT * FROM partner_contracts WHERE opportunity_id = ?", (opportunity,),
        ).fetchone()
        if existing is not None:
            if existing["organization_id"] != organization:
                raise _missing()
            if existing["offer_owner_digest"] != offer["owner_digest"]:
                raise HTTPException(409, "Oportunitatea are deja un contract legat de o altă versiune a ofertei.")
            response.status_code = 200
            return _projection(existing, _version(db, existing["id"]))

        contract_id = secrets.token_urlsafe(24)
        digest = hashlib.sha256(("nibiru:contract-offer:v1:" + offer["owner_digest"]).encode("ascii"))
        snapshot = {
            "id": "offer-version-" + digest.hexdigest()[:32],
            "number": len(negotiation["priorVersions"]) + 1,
            "createdAt": source["createdAt"],
            "interestConfirmedAt": source["response"]["createdAt"],
            "terms": source["offer"],
        }
        db.execute(
            """INSERT INTO partner_contracts
               (id, organization_id, opportunity_id, offer_owner_digest, offer_snapshot)
               VALUES (?, ?, ?, ?, ?)""",
            (contract_id, organization, opportunity, offer["owner_digest"], json.dumps(snapshot)),
        )
        _save(db, contract_id, 1, ContractData())
        return _projection(_contract(db, organization, contract_id), _version(db, contract_id))


@router.get("/opportunities/{opportunity_id}")
def by_opportunity(opportunity_id: OpportunityId, request: Request):
    organization = _organization(request)
    with _db() as db:
        contract = db.execute(
            "SELECT * FROM partner_contracts WHERE opportunity_id = ? AND organization_id = ?",
            (opportunity_id, organization),
        ).fetchone()
        if contract is None:
            raise _missing()
        return _projection(contract, _version(db, contract["id"]))


@router.get("/{contract_id}/versions/{version}")
def read_version(contract_id: ContractId, version: Version, request: Request):
    organization = _organization(request)
    with _db() as db:
        contract = _contract(db, organization, contract_id)
        return _projection(contract, _version(db, contract_id, version))


@router.post("/{contract_id}/versions", status_code=201)
def update(contract_id: ContractId, body: ContractUpdate, request: Request, response: Response):
    organization = _organization(request)
    with _db() as db:
        db.execute("BEGIN IMMEDIATE")
        contract = _contract(db, organization, contract_id)
        current = _version(db, contract_id)
        previous = ContractData.model_validate_json(current["data"])
        if body.data == previous and body.baseVersion in (current["version"], current["version"] - 1):
            response.status_code = 200
            return _projection(contract, current)
        if body.baseVersion != current["version"]:
            raise HTTPException(409, "Există o versiune mai nouă. Actualizează contractul și verifică modificările.")
        _save(db, contract_id, current["version"] + 1, body.data)
        return _projection(contract, _version(db, contract_id))
