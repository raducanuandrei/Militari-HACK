"""Source-backed partnership discovery; intentionally does not predict ROI."""
import os
import re
import unicodedata
from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .discovery_catalog import CATALOG, PORTRAITS, PROFESSIONAL_PAGES, Precedent
from .discovery_gemini import ResearchResult, research_web
from .discovery_grounded_cards import CardBusinessContact, CardPortrait
from .discovery_web import _host, discover_web

router = APIRouter(prefix="/api/v1/partners", tags=["parteneri"])
PUBLIC_CATALOG_PATH = "/api/v1/partners/public-catalog"
TargetKind = Literal["brand", "artist", "creator"]
ArtistType = Literal["", "solo", "band", "dj", "comedian"]
Market = Literal["RO", "GB", "US", "FR", "DE", "NL", "ES", "IT", "BE"]
# Fixed IDs only: P17 (company country), P27 (citizenship) or P495 (band origin).
# None of these properties establishes current location or willingness to travel.
MARKETS: dict[Market, tuple[str, str]] = {
    "RO": ("Q218", "România"),
    "GB": ("Q145", "Regatul Unit"),
    "US": ("Q30", "Statele Unite"),
    "FR": ("Q142", "Franța"),
    "DE": ("Q183", "Germania"),
    "NL": ("Q55", "Țările de Jos"),
    "ES": ("Q29", "Spania"),
    "IT": ("Q38", "Italia"),
    "BE": ("Q31", "Belgia"),
}
PUBLIC_TYPES = {"solo": "artist solo", "band": "trupă", "dj": "DJ", "comedian": "comedian de stand-up"}


class EventBrief(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    title: str = Field(min_length=1, max_length=120)
    category: str = Field(min_length=1, max_length=80)
    city: str = Field(default="", max_length=100)
    market: Market = "RO"  # Partner market, not the event city.
    audience: str = Field(default="", max_length=240)
    goal: str = Field(default="", max_length=120)
    contribution: str = Field(default="", max_length=500)
    webResearch: bool = Field(default=False, strict=True)
    targetKind: TargetKind = 'brand'
    genre: str = Field(default="", max_length=100)  # legacy single preference
    genres: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=8)
    artistType: ArtistType = ""
    eventDate: date | None = None
    budgetEur: float | None = Field(default=None, ge=0, le=10_000_000, allow_inf_nan=False, strict=True)
    excludeNames: list[Annotated[str, Field(min_length=1, max_length=120)]] = Field(default_factory=list, max_length=100)
    excludeIds: list[Annotated[str, Field(min_length=1, max_length=120)]] = Field(default_factory=list, max_length=100)

    @field_validator("eventDate", mode="before")
    @classmethod
    def iso_date(cls, value):
        if value is not None and not isinstance(value, date) and not (
            isinstance(value, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value)
        ):
            raise ValueError("Alege o dată calendaristică.")
        return value


class ResearchBrief(EventBrief):
    partnerName: str = Field(default="", max_length=120)
    language: Literal["ro", "en"] = "ro"
    requesterRole: Literal["brand", "artist", "creator", "festival"] | None = None
    structured: bool = Field(default=False, strict=True)


class PublicCatalogFilters(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    category: str = Field(default="Oricare", max_length=80)
    goal: str = Field(default="", max_length=120)
    city: str = Field(default="", max_length=100)
    targetKind: TargetKind = "brand"
    genres: list[Annotated[str, Field(min_length=1, max_length=60)]] = Field(default_factory=list, max_length=8)
    artistType: ArtistType = ""
    excludeIds: list[Annotated[str, Field(min_length=1, max_length=120)]] = Field(default_factory=list, max_length=100)


class Evidence(BaseModel):
    title: str
    url: str
    detail: str


class Partner(BaseModel):
    id: str
    artistType: ArtistType = ""
    fit: int | None = Field(default=None, ge=0, le=100)
    risk: int | None = Field(default=None, ge=0, le=100)
    pros: list[str] = Field(default_factory=list)
    cons: list[str] = Field(default_factory=list)
    costEur: float | None = None
    contactUrl: str | None = None
    approvedCollaborationEmail: str | None = None
    imageUrl: str | None = None
    name: str
    category: str
    website: str
    rationale: str
    activation: str
    evidence: list[Evidence]
    targetKind: TargetKind = 'brand'


class DiscoveryResult(BaseModel):
    partners: list[Partner]
    reserve: list[Partner] = Field(default_factory=list)
    hasMore: bool = False
    mode: str = "catalog"
    notice: str = (
        "Selecție din catalog, pe baza nișei și a filtrelor alese. Orașul și publicul ajută la ordonarea rezultatelor. Nu confirmă interesul, "
        "disponibilitatea sau câștigurile unei colaborări noi."
    )


def normalize(text: str) -> str:
    deaccented = "".join(
        ch for ch in unicodedata.normalize("NFKD", text.casefold()) if not unicodedata.combining(ch)
    )
    return " ".join(re.findall(r"[a-z0-9]+", deaccented))


NICHES = {
    "muzica si festivaluri": "music",
    "muzica": "music",
    "festivaluri": "music",
    "music": "music",
    "sport si fitness": "sport",
    "sport": "sport",
    "fitness": "sport",
    "business si tehnologie": "business",
    "business": "business",
    "tech": "business",
    "food lifestyle": "food",
    "food si lifestyle": "food",
    "food": "food",
    "cultura si comunitate": "culture",
    "cultura": "culture",
    "culture": "culture",
}

GOALS = {
    "expunere": "exposure",
    "clienti noi": "acquisition",
    "finantare": "finance",
    "produse si servicii": "goods",
    "exposure": "exposure",
    "acquisition": "acquisition",
    "finance": "finance",
    "goods": "goods",
}


# Sector tags curated from documented catalog entries, not from company names.
BRAND_SECTORS = {
    "Decathlon": ("Echipament sportiv", "Fitness", "Alergare"),
    "SportGuru": ("Echipament sportiv", "Alergare"),
    "Wizz Air": ("Transport și turism", "Alergare"),
    "AQUA Carpatica": ("Hidratare", "Băuturi"),
    "Banca Transilvania": ("Servicii financiare",),
    "Visa": ("Plăți", "Servicii financiare"),
    "Lidl România": ("Retail alimentar", "Gastronomie"),
    "Mega Image": ("Retail alimentar", "Gastronomie"),
    "Carrefour România": ("Retail alimentar", "Gastronomie"),
    "Orange România": ("Telecom", "Tehnologie"),
    "Raiffeisen Bank România": ("Servicii financiare", "Antreprenoriat"),
    "InnovX": ("Antreprenoriat", "Tehnologie"),
}
PUBLIC_BRAND_INTERESTS = {
    normalize(label): label for labels in BRAND_SECTORS.values() for label in labels
}


def _id(kind: str, name: str) -> str:
    return kind + "-" + normalize(name).replace(" ", "-")


def _excluded(brief: EventBrief) -> set[str]:
    return {normalize(text) for text in brief.excludeNames + brief.excludeIds}


def _genres(brief: EventBrief) -> dict[str, str]:
    """Prefer the new array and collapse spelling variants before scoring or requesting research."""
    result = {}
    for value in brief.genres or [brief.genre]:
        key = normalize(value)
        if brief.targetKind == "brand" and key in PUBLIC_BRAND_INTERESTS:
            result.setdefault(key, PUBLIC_BRAND_INTERESTS[key])
        elif brief.targetKind != "brand" and key:
            key = GENRE_ALIASES.get(key, key)
            result.setdefault(key, PUBLIC_GENRES.get(key, value))
    return result


def _approved_inbox(row: Precedent) -> str | None:
    email = row.collaboration_email
    if (row.allow_collaboration_email is True and email and len(email) <= 254
            and ".." not in email and not email.startswith(".") and ".@" not in email
            and re.fullmatch(r"[a-zA-Z0-9._+-]{1,64}@[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*\.[a-zA-Z]{2,63}", email)):
        return email
    return None


def _partner(
    row: Precedent, brief: EventBrief, *, matched: list[str], city_fit: bool, goal_fit: bool,
    audience: list[str], channels: list[str],
) -> Partner:
    # Fit = explained heuristic weights, not a probability.
    # Risk = open verification items, not a judgment about the person.
    pros = [row.source_title]
    cons = []
    fit = 30
    risk = 40  # availability and cost are both unknown in this catalog
    if matched:
        fit += 20  # any of the requested genres qualifies, not a bonus per tag
        label = "Interes comun: " if brief.targetKind == "brand" else "Gen sau format comun: "
        pros.append(label + ", ".join(matched) + ".")
    elif brief.targetKind != "brand" and (brief.genres or brief.genre):
        risk += 15
        cons.append("Niciunul dintre genurile alese nu e documentat aici." if len(brief.genres) > 1
                    else "Genul ales nu este documentat în acest profil.")
    if city_fit:
        fit += 15
        pros.append("Precedent în orașul ales.")
    elif brief.city:
        risk += 10
        cons.append("Nu avem un precedent local pentru orașul ales.")
    if goal_fit:
        fit += 10
        goal_label = PUBLIC_GOALS[GOALS[normalize(brief.goal)]]
        pros.append(f"Merită explorat pentru {goal_label}. Condițiile se confirmă direct.")
    elif brief.goal:
        risk += 10
        cons.append("Confirmă dacă obiectivul tău intră în tipul de colaborări acceptat.")
    if audience:
        fit += min(len(audience) * 5, 15)
        pros.append("Teme comune cu evenimentul: " + ", ".join(audience[:3]) + ".")
    elif brief.audience:
        risk += 10
        cons.append("Nu avem informații despre suprapunerea publicului.")
    if channels:
        fit += min(len(channels) * 5, 10)
        pros.append("Ai o contribuție relevantă: " + ", ".join(channels[:2]) + ".")

    contact = PROFESSIONAL_PAGES.get(row.name)
    if not contact:
        risk += 15
        cons.append("Canalul de colaborare trebuie confirmat.")
    when = " pentru " + brief.eventDate.strftime("%d.%m.%Y") if brief.eventDate else ""
    if brief.budgetEur is None:
        cost = "Costul nu este confirmat."
    else:
        ceiling = f"{brief.budgetEur:,.2f}".rstrip("0").rstrip(".").replace(",", " ").replace(".", ",")
        cost = f"Încadrarea în bugetul de {ceiling} € nu este confirmată."
    if not cons:
        year = re.search(r"\b20[0-9]{2}\b", row.source_title)
        if year:
            cons.append(f"Precedent din {year[0]}; cere condițiile actuale.")
    cons.extend(["Disponibilitate neconfirmată" + when + ".", cost])
    return Partner(
        id=_id(row.target_kind, row.name), name=row.name, category=row.vertical,
        approvedCollaborationEmail=_approved_inbox(row),
        website=row.website, activation=row.activation, targetKind=brief.targetKind, artistType=row.artist_type,
        fit=fit, risk=risk, pros=pros, cons=cons, contactUrl=contact, imageUrl=PORTRAITS.get(row.name),
        rationale=" ".join([row.source_summary, *pros[1:]]),
        evidence=[Evidence(title=row.source_title, url=row.source_url, detail=row.source_summary)],
    )


def catalog_partners(brief: EventBrief, *, limit: int = 3) -> list[Partner]:
    """Deterministic and provider-free. Preserve the legacy three-card helper default."""
    category = normalize(brief.category)
    niche = NICHES.get(category)
    if not niche and category != "oricare":
        return []
    goal = GOALS.get(normalize(brief.goal))
    city = normalize(brief.city)
    city = {"bucharest": "bucuresti", "cluj napoca": "cluj"}.get(city, city)
    city_keys = {city, "cluj napoca"} if city == "cluj" else {city}
    crowd = set(normalize(f"{brief.title} {brief.audience}").split())
    channels = set(normalize(brief.contribution).split())
    genres = _genres(brief)
    event_title = f" {normalize(brief.title)} "
    seen = _excluded(brief)
    ranked: list[Partner] = []
    for row in CATALOG:
        name = normalize(row.name)
        ident = normalize(_id(row.target_kind, row.name))
        if (row.target_kind != brief.targetKind or (niche and niche not in row.niches) or not name
                or name in seen or ident in seen or f" {name} " in event_title):
            continue
        if brief.targetKind == "artist" and brief.artistType and row.artist_type != brief.artistType:
            continue
        if row.name == "Selly" and " beach please " in event_title:
            continue  # documented organizer, not a new external prospect
        audience = sorted(crowd.intersection(row.signals))
        tags = set(row.signals) | set(normalize(row.vertical).split())
        matched = [label for key, label in genres.items() if tags.issuperset(key.split())]
        if brief.targetKind == "brand" and genres:
            row_sectors = {normalize(label) for label in BRAND_SECTORS.get(row.name, ())}
            matched = [label for key, label in genres.items() if key in row_sectors]
            if not matched:
                continue
        if row.name == "Ovvy" and not (audience or matched):
            continue
        seen.update((name, ident))
        ranked.append(_partner(
            row, brief, matched=matched, city_fit=bool(city and city_keys.intersection(row.cities)),
            goal_fit=bool(goal and goal in row.goals), audience=audience,
            channels=sorted(channels.intersection(row.channels)),
        ))
    # Where all signals tie, prefer a precise genre over a broader festival reference.
    ranked.sort(key=lambda hit: (
        -(hit.fit or 0), hit.risk or 0,
        normalize(hit.category.partition("·")[2]) not in genres, hit.name.casefold(),
    ))
    return ranked[:max(0, limit)]


PUBLIC_NICHES = {
    "music": "Muzică și festivaluri",
    "sport": "Sport și fitness",
    "business": "Business și tehnologie",
    "food": "Food și lifestyle",
    "culture": "Cultură și comunitate",
}
PUBLIC_CITIES = {
    "bucuresti": "București",
    "cluj": "Cluj-Napoca",
    "cluj napoca": "Cluj-Napoca",
    "constanta": "Constanța",
    "timisoara": "Timișoara",
    "iasi": "Iași",
    "online": "online, România",
    "costinesti": "Costinești",
    "bontida": "Bonțida",
    "brasov": "Brașov",
}
PUBLIC_GOALS = {
    "exposure": "expunere",
    "acquisition": "atragere de clienți noi",
    "finance": "parteneriat cu buget",
    "goods": "parteneriat în produse sau servicii",
}


@router.post("/public-catalog", response_model=DiscoveryResult)
def public_catalog(filters: PublicCatalogFilters, request: Request, response: Response) -> DiscoveryResult:
    """Public, bundled precedents only, with no identity, provider or private-data access."""
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site", "same-origin") != "same-origin" or (
        origin and origin != str(request.base_url).rstrip("/")
    ):
        raise HTTPException(403, "Cerere din altă origine.")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "Format JSON necesar.")
    response.headers["Cache-Control"] = "no-store"
    brief = EventBrief(title="SYNQ", **filters.model_dump())
    rows = [row.model_copy(update={"approvedCollaborationEmail": None, "contactUrl": None})
            for row in catalog_partners(brief, limit=11)]
    return DiscoveryResult(partners=rows[:5], reserve=rows[5:10], hasMore=len(rows) > 10)


@router.post("/discover", response_model=DiscoveryResult)
async def discover(brief: EventBrief, request: Request, response: Response) -> DiscoveryResult:
    response.headers["Cache-Control"] = "no-store"
    if brief.market != "RO":
        raise HTTPException(422, "Pentru parteneri din alte țări, alege căutarea online.")
    choices = catalog_partners(brief, limit=11)
    local = DiscoveryResult(partners=choices[:5], reserve=choices[5:10], hasMore=len(choices) > 10)
    if not brief.webResearch:
        return local
    if brief.artistType or brief.genres:
        local.notice = "Filtrele avansate se aplică în catalog. Pentru cercetare web folosește Gemini. " + local.notice
        return local
    key = os.getenv("NIBIRU_BRAVE_ANSWERS_KEY", "").strip()
    if (
        not key
        or os.getenv("NIBIRU_ENABLE_LIVE_RESEARCH") != "1"
        or not (request.scope.get("session") or {}).get("sub")
        or request.headers.get("sec-fetch-site") == "cross-site"
    ):
        local.notice = "Căutarea live nu este activă pentru această sesiune. " + local.notice
        return local
    niche = PUBLIC_NICHES.get(NICHES.get(normalize(brief.category), ""))
    if not niche:
        local.notice = "Alege o nișă acceptată pentru căutarea live. " + local.notice
        return local
    rows = await discover_web(
        key,
        niche,
        PUBLIC_CITIES.get(normalize(brief.city), "România"),
        PUBLIC_GOALS.get(GOALS.get(normalize(brief.goal), ""), "parteneriat de eveniment"),
        target_kind=brief.targetKind,
    )
    title = f" {normalize(brief.title)} "
    partners = []
    seen = _excluded(brief)
    for row in rows:
        ident = _id(brief.targetKind, row["name"])
        name = normalize(row["name"])
        if not name or name in seen or normalize(ident) in seen or f" {name} " in title:
            continue
        seen.update((name, normalize(ident)))
        partners.append(Partner(
            id=ident, name=row["name"],
            category="Precedent identificat online",
            website=row["website"],
            rationale="Rezultat de cercetare asistată de AI. Verifică precedentul pe pagina oficială înainte de ofertă.",
            activation="Propune o activare similară, apoi confirmă contribuțiile și modul de măsurare cu partenerul.",
            evidence=[Evidence(title="Sursa precedentului", url=row["url"], detail=row["observation"])],
            targetKind=brief.targetKind,
        ))
    if partners:
        return DiscoveryResult(
            partners=partners,
            mode="web",
            notice=(
                "Rezultate citate, identificate de AI prin Brave Answers; verifică sursele. "
                "Nu confirmă interesul, disponibilitatea ori rezultate viitoare."
            ),
        )
    local.notice = "Căutarea live nu a returnat rezultate citabile. " + local.notice
    return local

PUBLIC_GENRES = {normalize(label): label for label in (
    "Trap", "Hip-hop", "Rap", "Pop", "Dance", "Folclor", "Stand-up", "Fitness",
    "Gaming", "Gastronomie", "Tehnologie", "Cultură", "Alergare", "Video", "Lifestyle",
    "Rock", "Electronică", "Jazz", "R&B", "House", "Techno", "Indie", "Reggaeton",
    "Afrobeat", "Metal", "Drum and bass", "Reggae", "Latin", "Muzică clasică", "Funk",
    "Soul", "Disco", "K-pop", "Country", "Blues", "Punk", "Manele", "Muzică populară",
    "Dubstep", "Alternative",
)}
GENRE_ALIASES = {
    "hiphop": "hip hop", "standup": "stand up", "rnb": "r b", "kpop": "k pop",
    "dnb": "drum and bass", "drum bass": "drum and bass", "electronic": "electronica",
    "muzica electronica": "electronica",
}


def _grounded_enrichment(kind: TargetKind, name: str, identity_source: str):
    """Re-use reviewed metadata only when a citation also confirms the domain."""
    host = _host(identity_source)
    if not host:
        return None, None
    row = next((p for p in CATALOG if p.target_kind == kind and normalize(p.name) == normalize(name)
                and host == _host(p.website)), None)
    if row is None:
        return None, None
    asset = PORTRAITS.get(row.name)
    portrait = CardPortrait(url=asset, credit="SYNQ · catalog credit",
                            creditUrl=f"/partner-portraits/credits.html#{_id(kind, row.name)}") if asset else None
    page = PROFESSIONAL_PAGES.get(row.name)
    approved = _approved_inbox(row)
    contact = None
    if approved and page and (page_host := _host(page)):
        mailbox, domain = approved.rsplit("@", 1)
        if (domain.lower().removeprefix("www.") == page_host
                and mailbox.lower() in {"booking", "partnerships", "collaborations", "brand", "sponsorships"}):
            contact = CardBusinessContact(sourceUrl=page, available=True)
    return portrait, contact


@router.post("/research", response_model=ResearchResult, response_model_exclude_unset=True)
async def research(brief: ResearchBrief, request: Request, response: Response) -> ResearchResult:
    response.headers["Cache-Control"] = "private, no-store"
    subject = (request.scope.get("session") or {}).get("sub")
    if not subject or os.getenv("AUTH_DISABLED", "false").lower() == "true":
        raise HTTPException(401, "Cercetarea Gemini necesită un cont autentificat.")
    origin = request.headers.get("origin")
    if request.headers.get("sec-fetch-site", "same-origin") != "same-origin" or (
        origin and origin != str(request.base_url).rstrip("/")
    ):
        raise HTTPException(403, "Cerere din altă origine.")
    if request.headers.get("content-type", "").split(";", 1)[0].strip().lower() != "application/json":
        raise HTTPException(415, "Format JSON necesar.")
    if not brief.webResearch:
        raise HTTPException(422, "Cere explicit cercetarea Gemini.")
    if brief.partnerName and brief.market != "RO":
        raise HTTPException(422, "Poți cere un profil anume doar din catalogul din România.")
    niche = PUBLIC_NICHES.get(NICHES.get(normalize(brief.category), ""))
    if not niche:
        raise HTTPException(422, "Alege o nișă acceptată pentru cercetare.")
    partner = ""
    if brief.partnerName:
        partner = next((p.name for p in catalog_partners(brief, limit=len(CATALOG))
                        if normalize(p.name) == normalize(brief.partnerName)), "")
        if not partner:
            raise HTTPException(422, "Alege un profil din catalogul acestei nișe.")
    # Only server-owned strings cross the provider boundary. Never send raw free-text tags.
    public_labels = PUBLIC_BRAND_INTERESTS if brief.targetKind == "brand" else PUBLIC_GENRES
    genres = [public_labels[key] for key in _genres(brief) if key in public_labels]
    structured = {"structured": True, "enrich": _grounded_enrichment if brief.market == "RO" else None} if brief.structured else {}
    return await research_web(
        subject=subject, kind=brief.targetKind, niche=niche,
        country=MARKETS[brief.market][1],
        city=PUBLIC_CITIES.get(normalize(brief.city), "nespecificată"),
        goal=PUBLIC_GOALS.get(GOALS.get(normalize(brief.goal), ""), "parteneriat"),
        genre=", ".join(genres), partner=partner,
        artist_type=PUBLIC_TYPES.get(brief.artistType, "") if brief.targetKind == "artist" else "",
        language=brief.language, requester_role=brief.requesterRole,
        **structured,
    )
