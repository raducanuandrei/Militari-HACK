"""Ephemeral, attributed Google-grounded cards, separate from member identities."""
from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from collections.abc import Callable
from typing import Annotated, Literal
from urllib.parse import unquote

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .discovery_web import _host

Kind = Literal["artist", "brand", "creator"]
CriterionKey = Literal["audience", "delivery", "precedent"]
Signal = Literal["supports", "partial", "concern"]
Statement = Annotated[str, Field(min_length=8, max_length=320)]
_PHONE_OR_NUMBER = re.compile(r"(?:\d[ \t().+-]*){7,}")
_DATES = re.compile(r"\b(?:20\d\d[-./]\d{1,2}[-./]\d{1,2}|\d{1,2}[-./]\d{1,2}[-./]20\d\d)\b")


def normalized_name(value: str) -> str:
    accentless = "".join(c for c in unicodedata.normalize("NFKD", value.casefold()) if not unicodedata.combining(c))
    return " ".join(re.findall(r"\w+", accentless))


def _public_copy(value):
    normalized = unicodedata.normalize("NFKC", value)
    if (not normalized.strip()
            or re.search(r"[@<>%€$]|https?://|\bwww\.|[\r\n\x00-\x1f\x7f]|\(at\)|\[at\]", normalized, re.I)
            or _PHONE_OR_NUMBER.search(_DATES.sub("", normalized))):
        raise ValueError("Contact details, prices, links and markup are not public report text.")
    return value


class ContractModel(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, str_strip_whitespace=False)


class ProviderCriterion(ContractModel):
    key: CriterionKey
    status: Signal
    detail: Statement

    _validate_detail = field_validator("detail")(_public_copy)


class ProviderCandidate(ContractModel):
    name: str = Field(min_length=2, max_length=80, description="Exact public professional or organization name")
    identity: Statement = Field(description="Evidence explicitly identifying this named professional or business")
    benefitRequester: Statement = Field(description="Conditional benefit, not a forecast or promise")
    benefitPartner: Statement = Field(description="Conditional benefit, not a forecast or promise")
    verificationQuestion: Statement
    criteria: list[ProviderCriterion] = Field(max_length=3, description="Omit any criterion without attributable evidence")

    _validate_text = field_validator(
        "name", "identity", "benefitRequester", "benefitPartner", "verificationQuestion"
    )(_public_copy)


class ProviderCards(ContractModel):
    candidates: list[ProviderCandidate] = Field(max_length=5)


class CardEvidence(BaseModel):
    title: str
    url: str
    detail: str


class CardCriterion(ProviderCriterion):
    sourceUrl: str


class CardReport(BaseModel):
    benefitRequester: str
    benefitPartner: str
    verificationQuestion: str
    criteria: list[CardCriterion]


class CardPortrait(BaseModel):
    url: str = Field(pattern=r"^/partner-portraits/[a-z0-9-]+\.(?:jpg|png)$")
    credit: str
    creditUrl: str = Field(pattern=r"^/partner-portraits/credits\.html#[a-z0-9-]+$")


class CardBusinessContact(BaseModel):
    sourceUrl: str
    available: Literal[True] = True


class GroundedCard(BaseModel):
    id: str
    name: str
    category: str
    targetKind: Kind
    fit: int | None
    evidenceCoverage: int
    pros: list[str]
    cons: list[str]
    rationale: str
    activation: str
    evidence: list[CardEvidence]
    portrait: CardPortrait | None = None
    report: CardReport
    businessContact: CardBusinessContact | None = None


Enrichment = Callable[[Kind, str, str], tuple[CardPortrait | None, CardBusinessContact | None]]
_WEIGHTS = {
    # Score relevance against the requester goal. Coverage is reported separately.
    "expunere": {"audience": 55, "delivery": 20, "precedent": 25},
    "atragere de clienți noi": {"audience": 45, "delivery": 35, "precedent": 20},
    "parteneriat cu buget": {"audience": 15, "delivery": 40, "precedent": 45},
    "parteneriat în produse sau servicii": {"audience": 20, "delivery": 55, "precedent": 25},
}
_DEFAULT_WEIGHTS = {"audience": 35, "delivery": 35, "precedent": 30}
_SIGNAL = {"supports": 100, "partial": 50, "concern": 0}
_UNKNOWN_BENEFITS = {
    "ro": ("Beneficiu neconfirmat din sursele disponibile.", "Ce rezultate v-ar face să considerați colaborarea un succes?"),
    "en": ("Benefit not confirmed in the available sources.", "Which outcomes would make this partnership successful for both sides?"),
}


def response_format() -> dict:
    return {"type": "text", "mime_type": "application/json", "schema": ProviderCards.model_json_schema()}


def _annotations(raw: str, items: list) -> list[tuple[int, int, str, str]]:
    result = []
    for item in items[:50]:
        if not isinstance(item, dict) or item.get("type") != "url_citation":
            continue
        url, title = item.get("url"), item.get("title")
        left, right = item.get("start_index"), item.get("end_index")
        if (not isinstance(url, str) or not _host(url) or "@" in unquote(url) or type(left) is not int or type(right) is not int
                or not 0 <= left < right <= len(raw)):
            continue
        if not isinstance(title, str) or not (1 <= len(title) <= 120):
            title = _host(url)
        try:
            title = _public_copy(title)
        except ValueError:
            title = _host(url)
        result.append((left, right, url, title))
    return result


def _source(raw: str, value: str, citations: list[tuple[int, int, str, str]]) -> CardEvidence | None:
    # Provider annotations, not user/Gemini-supplied citation fields, must cover
    # the complete unambiguous JSON string holding this claim.
    found = set()
    for chunk in {json.dumps(value, ensure_ascii=False), json.dumps(value, ensure_ascii=True)}:
        positions = [m.start() for m in re.finditer(re.escape(chunk), raw)]
        found.update((pos + 1, pos + len(chunk) - 1) for pos in positions)
    if len(found) != 1:
        return None
    start, end = next(iter(found))
    matches = [(right - left, url, title) for left, right, url, title in citations if left <= start and right >= end]
    if not matches:
        return None
    # Prefer the citation whose span is most specific to this claim.
    _, url, title = min(matches)
    return CardEvidence(title=title, url=url, detail=value)


def _unique_pairs(pairs: list[tuple[str, object]]) -> dict[str, object]:
    result: dict[str, object] = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("Duplicate structured result property.")
        result[key] = value
    return result


def cards_from_response(raw: str, annotations: list, *, kind: Kind, category: str, country: str,
                        goal: str, partner: str, language: str, enrich: Enrichment | None) -> list[GroundedCard]:
    parsed = ProviderCards.model_validate(json.loads(raw, object_pairs_hook=_unique_pairs))
    citations = _annotations(raw, annotations)
    weights = _WEIGHTS.get(goal, _DEFAULT_WEIGHTS)
    unknown, fallback_question = _UNKNOWN_BENEFITS.get(language, _UNKNOWN_BENEFITS["ro"])
    cards = []
    seen = set()
    for entry in parsed.candidates:
        name = normalized_name(entry.name)
        if (not name or name in seen or f" {name} " not in f" {normalized_name(entry.identity)} "
                or (partner and normalized_name(partner) != name)):
            continue
        identity = _source(raw, entry.identity, citations)
        if identity is None:
            continue
        seen.add(name)
        evidence = [identity]
        report_criteria = []
        covered_hosts = set()
        pros, cons = [], []
        criteria_by_key = {line.key: line for line in entry.criteria}
        if len(criteria_by_key) != len(entry.criteria):
            # Conflicting valuations are not a basis for a match score.
            criteria_by_key = {}
        for key, line in criteria_by_key.items():
            support = _source(raw, line.detail, citations)
            if support is None:
                continue
            evidence.append(support)
            covered_hosts.add(_host(support.url))
            report_criteria.append(CardCriterion(key=key, status=line.status, detail=line.detail, sourceUrl=support.url))
            (pros if line.status == "supports" else cons).append(line.detail)
        score = None
        coverage = sum(weights[line.key] for line in report_criteria)
        if coverage == 100 and len(covered_hosts) >= 2:
            score = (sum(weights[line.key] * _SIGNAL[line.status] for line in report_criteria) + 50) // 100
        report_copies = []
        for value in (entry.benefitRequester, entry.benefitPartner):
            source = _source(raw, value, citations)
            if source:
                evidence.append(source)
            report_copies.append(value if source else unknown)
        # Verification questions are not evidence; keep uncited text out of
        # the card. The platform supplies a neutral suggested question.
        question = _source(raw, entry.verificationQuestion, citations)
        if question:
            evidence.append(question)
        next_step = entry.verificationQuestion if question else fallback_question
        portrait, contact = enrich(kind, entry.name, identity.url) if enrich else (None, None)
        identifier = hashlib.sha256(f"{kind}\0{country}\0{name}\0{_host(identity.url)}".encode()).hexdigest()[:16]
        cards.append(GroundedCard(
            id=f"grounded-{identifier}", name=entry.name, category=category, targetKind=kind,
            fit=score, evidenceCoverage=coverage, pros=pros, cons=cons, rationale=identity.detail, activation=next_step,
            evidence=evidence, portrait=portrait, businessContact=contact,
            report=CardReport(benefitRequester=report_copies[0], benefitPartner=report_copies[1],
                              verificationQuestion=next_step, criteria=report_criteria),
        ))
    return cards
