"""Small, manually checked catalog of public precedents, not a partner database.

The briefs, interest and partnership economics in this app are never inferred from
these sources. Sources below are public communications from the named business.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class Precedent:
    name: str
    vertical: str
    website: str
    niches: tuple[str, ...]
    cities: tuple[str, ...]
    signals: tuple[str, ...]
    goals: tuple[str, ...]
    channels: tuple[str, ...]
    source_title: str
    source_url: str
    source_summary: str
    activation: str
    target_kind: str = "brand"
    artist_type: str = ""
    # Reviewed professional inboxes only. A website, listing or login address
    # is not permission to publish a collaboration contact.
    collaboration_email: str | None = None
    allow_collaboration_email: bool = False


CATALOG = (
    Precedent(
        "Decathlon", "Echipament sportiv", "https://www.decathlon.ro",
        ("sport",), ("bucuresti",), ("alergare", "alergatori", "maraton", "fitness", "sportivi", "running", "cursa"),
        ("goods", "acquisition"), ("stand", "spatiu", "kit", "degustare"),
        "Decathlon × Bucharest International Half Marathon",
        "https://www.decathlon.ro/lp/i/comunicate-de-presa",
        "Decathlon confirmă rolul de partener principal pentru semimaratonul din București.",
        "Propune un punct de probă pentru echipament și un cod de campanie. Urmărește probele și utilizările codului.",
    ),
    Precedent(
        "SportGuru", "Retail sportiv", "https://www.sportguru.ro",
        ("sport",), ("timisoara",), ("alergare", "alergatori", "semimaraton", "maraton", "running", "ciclism"),
        ("acquisition", "goods"), ("cod", "kit", "stand", "email", "comunitate"),
        "SportGuru × YOLO Events",
        "https://www.sportguru.ro/blog/yoloevents/",
        "SportGuru documentează o ofertă de participare la curse YOLO Events pentru clienții săi.",
        "Propune o ofertă reciprocă: cod de înscriere la cursă și beneficiu pentru participanți la echipament.",
    ),
    Precedent(
        "Wizz Air", "Transport și turism", "https://wizzair.com",
        ("sport",), ("cluj", "cluj napoca"), ("alergare", "alergatori", "semimaraton", "maraton", "running", "turism"),
        ("exposure", "goods"), ("stand", "bilete", "newsletter", "premii"),
        "Wizz Air — evenimente de alergare",
        "https://corporate.wizzair.com/sustainability/economy/",
        "Wizz Air include Cluj-Napoca între orașele cu evenimente proprii de alergare.",
        "Propune un pachet de vizită pentru participanți din alte orașe; interesul și rutele trebuie confirmate de partener.",
    ),
    Precedent(
        "AQUA Carpatica", "Apă și hidratare", "https://aquacarpatica.com",
        ("music", "food", "culture"), ("bucuresti", "cluj", "cluj napoca"),
        ("public", "familie", "festival", "hidratare", "cinema", "concert", "gastronomie", "mancare"),
        ("goods", "exposure"), ("stand", "spatiu", "degustare", "sampling", "hidratare"),
        "AQUA Carpatica — partener de hidratare",
        "https://blog.aquacarpatica.com/category/partners",
        "Brandul consemnează activări de hidratare la evenimente din București și Cluj-Napoca, inclusiv concerte și festivalul One World România.",
        "Propune un punct de hidratare și stabilește înainte cine asigură produsele, amplasarea și evidența distribuției.",
    ),
    Precedent(
        "Banca Transilvania", "Servicii financiare", "https://www.bancatransilvania.ro",
        ("music", "sport", "culture"), ("cluj", "cluj napoca", "constanta", "costinesti"),
        ("festival", "baschet", "public", "muzica", "cultura", "arene"),
        ("finance", "exposure"), ("stand", "promovare", "comunitate", "newsletter"),
        "BT — activări de festival și sport",
        "https://www.bancatransilvania.ro/files/app/media/relatii-investitori/environmental-social-governance/rapoarte/2024/Raport-Sustenabilitate.pdf#page=170",
        "Raportul BT documentează activări de festival, inclusiv un teren de baschet la Beach, Please!",
        "Propune o experiență practică pentru participanți și un plan de măsurare înainte să trimiți oferta.",
    ),
    Precedent(
        "Visa", "Plăți", "https://www.visa.ro",
        ("music",), ("cluj", "cluj napoca"), ("cashless", "festival", "plati", "muzica"),
        ("exposure", "goods", "finance"), ("stand", "digital", "spatiu", "promovare"),
        "Visa × UNTOLD",
        "https://www.visa.ro/untoldsponsorship.html",
        "Visa își prezintă rolul de partener de plăți al UNTOLD și descrie un punct de hidratare la festival.",
        "Propune o activare de plăți fără numerar. Verifică mai întâi dacă locația are exclusivitate în categoria plăților.",
    ),
    Precedent(
        "Lidl România", "Retail alimentar", "https://www.lidl.ro",
        ("music", "food", "culture"), ("cluj", "cluj napoca", "bontida"),
        ("festival", "gastronomie", "food", "culinar", "muzica", "foodies", "mancare", "produse"),
        ("goods", "exposure", "acquisition"), ("stand", "degustare", "sampling", "spatiu"),
        "Lidl × Electric Castle — activare culinară",
        "https://corporate.lidl.ro/pentru-media/comunicate-de-presa/2023/noutatile-din-line-up-ul-lidl-romania-electriccastle-2023",
        "Lidl documentează amenajarea unor zone de gătit și servire de mâncare la Electric Castle.",
        "Propune o zonă de degustare cu capacitate și logistică definite. Notează separat probele și codurile folosite.",
    ),
    Precedent(
        "Mega Image", "Retail alimentar", "https://www.mega-image.ro",
        ("food", "music", "culture"), ("cluj", "cluj napoca"),
        ("gastronomie", "mancare", "foodies", "gatit", "muzica", "festival", "atelier"),
        ("acquisition", "exposure", "goods"), ("stand", "degustare", "bilete", "promovare", "atelier"),
        "Mega Image × Jazz in the Park",
        "https://static.mega-image.ro/site/binaries/content/assets/pdf/mega-image-romania-ro/regulamente/regulament_jip.pdf",
        "Regulamentul activării descrie invitații la festival și o experiență de gătit la Cluj-Napoca.",
        "Propune un atelier culinar cu rezervări distincte și cod de campanie, fără să schimbi liste de clienți.",
    ),
    Precedent(
        "Carrefour România", "Retail alimentar", "https://carrefour.ro",
        ("food", "culture"), (), ("gastronomie", "familie", "gatit", "mancare", "producatori", "culinar", "ateliere"),
        ("acquisition", "goods"), ("stand", "degustare", "spatiu", "atelier", "comunitate"),
        "Carrefour România — experiențe Act for Good",
        "https://carrefour.ro/corporate/actforgood/experiente",
        "Carrefour documentează un weekend culinar și alte ateliere susținute prin programul de loialitate.",
        "Propune un atelier cu producători locali și un cod opțional de revenire pentru participanți.",
    ),
    Precedent(
        "Orange România", "Telecom și tehnologie", "https://www.orange.ro",
        ("business", "music"), ("cluj", "cluj napoca"),
        ("tehnologie", "tech", "business", "b2b", "conectivitate", "startup", "festival"),
        ("goods", "acquisition", "exposure"), ("stand", "scena", "demo", "promovare"),
        "Orange × Samsung — demonstrație la UNTOLD",
        "https://newsroom.orange.ro/comunicate/orange-aduce-inovatia-5g-la-untold/",
        "Orange documentează o demonstrație 5G la festival realizată împreună cu Samsung.",
        "Propune o demonstrație practică sau o zonă cu conectivitate pentru eveniment. Definește înscrierile cu acord ca indicator.",
    ),
    Precedent(
        "Raiffeisen Bank România", "Servicii pentru afaceri", "https://www.raiffeisen.ro",
        ("business",), (),
        ("antreprenori", "antreprenoriat", "fondatori", "startup", "business", "imm", "b2b", "investitii"),
        ("finance", "acquisition"), ("atelier", "scena", "newsletter", "comunitate"),
        "Raiffeisen × InnovX — MoonShotX",
        "https://www.raiffeisen.ro/ro/corporatii/programe/moonshotx.html",
        "Raiffeisen prezintă un program de dezvoltare pentru companii românești realizat cu InnovX.",
        "Propune un atelier pentru fondatori și întâlniri rezervabile. Nu sugera finanțare fără confirmarea băncii.",
    ),
    Precedent(
        "InnovX", "Accelerare și comunitate de business", "https://innovx.eu",
        ("business",), (),
        ("antreprenori", "startup", "fondatori", "business", "b2b", "imm", "investitii"),
        ("goods", "acquisition", "exposure"), ("atelier", "scena", "demo", "comunitate"),
        "InnovX × Raiffeisen — MagicMoon",
        "https://www.raiffeisen.ro/ro/despre-noi/comunicate-de-presa/2026/raiffeisen-bank-romania-si-innovx-lanseaza-magicmoon-competitie-dedicata-antreprenorilor-romani-sub-30-de-ani-care-doresc-sa-se-extinda-international.html",
        "Partenerul Raiffeisen confirmă că a lansat cu InnovX o inițiativă de sprijin pentru fondatori.",
        "Propune o sesiune de feedback pentru afaceri, cu înscrieri și criterii convenite de ambele părți.",
    ),
)

# Only public names/project names and published professional work. No personal
# contacts, profile metrics or inferred personal characteristics are retained.
CATALOG += (
    Precedent(
        "Irina Rimes", "Artist · pop", "https://globalrecords.com/our-artists/irina-rimes/",
        ("music",), ("cluj", "cluj napoca"), ("pop", "concert", "festival", "muzica"),
        ("exposure", "acquisition"), ("scena", "show", "bilete", "promovare"),
        "UNTOLD 2024 — programul public",
        "https://untold.com/news/0dbdb4be-9bae-4bc1-a417-94a105dc083f",
        "Organizatorul a anunțat-o în programul scenei principale la ediția din 2024.",
        "Propune un moment live; clarifică onorariul, fereastra de promovare și eventualele drepturi de filmare.",
        "artist", "solo",
    ),
    Precedent(
        "Delia", "Artist · pop și spectacol", "https://electriccastle.ro/ec-mag/303/electric-castle-8-something-bold-something-new-something-to-borrow-and-share-too",
        ("music",), ("cluj", "cluj napoca", "bontida"), ("pop", "concert", "festival", "muzica", "spectacol"),
        ("exposure", "acquisition"), ("scena", "show", "bilete", "promovare"),
        "Electric Castle — ediția a opta",
        "https://electriccastle.ro/ec-mag/303/electric-castle-8-something-bold-something-new-something-to-borrow-and-share-too",
        "Electric Castle a inclus-o pe Delia în programul public al ediției a opta.",
        "Propune un format scenic clar. Confirmă separat condițiile tehnice, audiența și promovarea.",
        "artist", "solo",
    ),
    Precedent(
        "Subcarpați", "Artist · hip-hop și folclor", "https://electriccastle.ro/previous-editions",
        ("music", "culture"), ("cluj", "cluj napoca", "bontida"),
        ("hip", "hop", "folclor", "festival", "muzica", "cultura"),
        ("exposure", "acquisition"), ("scena", "show", "bilete", "comunitate"),
        "Electric Castle — arhiva edițiilor",
        "https://electriccastle.ro/previous-editions",
        "Organizatorul include Subcarpați în arhiva publică a artiștilor din edițiile trecute.",
        "Propune un moment de program centrat pe legătura dintre public și muzica locală.",
        "artist", "band",
    ),
    Precedent(
        "INNA", "Artist · pop și dance", "https://globalrecords.com/our-artists/inna/",
        ("music",), (), ("dance", "pop", "festival", "muzica", "concert"),
        ("exposure", "acquisition"), ("scena", "show", "bilete", "promovare"),
        "Global Records — The Concert Drive-In",
        "https://vip.globalrecords.com/bilete-the-concert-drive-in-56011/",
        "Organizatorul o listează în programul The Concert Drive-In, un eveniment susținut de Lidl și Mastercard.",
        "Propune un concert sau o apariție cu livrabile distincte; confirmă separat bugetul și drepturile de conținut.",
        "artist", "solo",
    ),
    Precedent(
        "Cătălin Bordea", "Artist · stand-up", "https://globaltalentunited.com/talents/catalin-bordea/",
        ("culture",), (), ("comedie", "standup", "stand", "spectacol", "cultura"),
        ("exposure", "acquisition"), ("scena", "show", "bilete"),
        "Global Talent United — portofoliu profesional",
        "https://globaltalentunited.com/talents/catalin-bordea/",
        "Agenția documentează activitatea profesională de actor și de comediant de stand-up.",
        "Propune un moment de stand-up cu durată și temă convenite, nu o recomandare sau o rezervare de talent.",
        "artist", "comedian",
    ),
    Precedent(
        "JamilaCuisine", "Creator · rețete video", "https://jamilacuisine.ro/",
        ("food",), (), ("retete", "gastronomie", "mancare", "gatit", "culinar", "degustare"),
        ("exposure", "acquisition", "goods"), ("atelier", "stand", "degustare", "promovare"),
        "JamilaCuisine — format video cu produse Lidl",
        "https://jamilacuisine.ro/mini-cheesecake-kunefe-reteta-video/",
        "Portofoliul public include o rețetă video care prezintă cumpărăturile de ingrediente de la Lidl.",
        "Propune un atelier culinar și un clip cu utilizarea reală a produsului; negociază marcarea și drepturile.",
        "creator",
    ),
    Precedent(
        "Andrei Roșu", "Creator · alergare și anduranță", "https://www.andreirosu.org/",
        ("sport", "culture", "business"), (), ("alergare", "alergatori", "sport", "maraton", "anduranta", "fundraising", "running", "comunitate"),
        ("exposure", "acquisition"), ("scena", "atelier", "comunitate"),
        "Andrei Roșu — portofoliu de sport și evenimente",
        "https://www.andreirosu.org/despre-andrei/",
        "Portofoliul consemnează apariții ca vorbitor la TEDx și proiecte care leagă alergarea de strângerea de fonduri.",
        "Propune o discuție despre anduranță sau un proiect comunitar și stabilește ce măsori înainte de eveniment.",
        "creator",
    ),
    Precedent(
        "Carmen Fit", "Creator · fitness", "https://globaltalentunited.com/talents/carmen-fit/",
        ("sport",), (), ("fitness", "sport", "antrenament", "comunitate", "atelier"),
        ("exposure", "acquisition", "goods"), ("stand", "atelier", "demo", "promovare"),
        "Global Talent United — portofoliu Carmen Fit",
        "https://globaltalentunited.com/talents/carmen-fit/",
        "Agenția descrie ateliere și apariții publice în zona de fitness.",
        "Propune un atelier de mișcare și conținut educațional, fără estimări neconfirmate de participanți sau reach.",
        "creator",
    ),
    Precedent(
        "Selly", "Creator · evenimente și video", "https://globaltalentunited.com/talents/selly/",
        ("music", "culture"), ("costinesti", "constanta"),
        ("video", "festival", "muzica", "comunitate"),
        ("exposure", "acquisition"), ("scena", "promovare", "comunitate"),
        "Beach, Please! — echipa de organizare",
        "https://beach-please.ro/about",
        "Organizatorul prezintă activitatea lui Selly în conducerea festivalului Beach, Please!.",
        "Propune un format editorial legat de experiența publicului, cu rolurile și drepturile convenite explicit.",
        "creator",
    ),
    Precedent(
        "Ovvy", "Creator · gaming și fotbal", "https://bucharestgamingweek.ro/invitati/ovvy",
        ("business", "sport"), ("bucuresti",), ("esports", "fotbal", "gaming", "streaming", "jocuri"),
        ("exposure", "acquisition"), ("scena", "demo", "atelier", "comunitate"),
        "Bucharest Gaming Week — profil Ovvy",
        "https://bucharestgamingweek.ro/invitati/ovvy",
        "Bucharest Gaming Week îl prezintă pe Ovvy în programul dedicat creatorilor.",
        "Propune o sesiune demonstrativă sau un mini-turneu, dacă gamingul și fotbalul fac parte din brief.",
        "creator",
    ),
    Precedent(
        "Povești din București", "Creator · cultură urbană", "https://globaltalentunited.com/talents/povesti-din-bucuresti-by-evelyne-vilcu/",
        ("culture", "food"), ("bucuresti",), ("cultura", "turism", "gastronomie", "mancare", "local", "comunitate"),
        ("exposure", "acquisition"), ("atelier", "promovare", "comunitate", "degustare"),
        "Global Talent United — Povești din București",
        "https://globaltalentunited.com/talents/povesti-din-bucuresti-by-evelyne-vilcu/",
        "Portofoliul descrie un proiect editorial care documentează evenimente, locuri și experiențe culinare din București.",
        "Propune o poveste despre eveniment sau un tur contextual, cu documentarea clară a livrabilelor.",
        "creator",
    ),
    Precedent(
        "Valentin Bosioc", "Creator · antrenamente video", "https://valentinbosioc.com/",
        ("sport",), (), ("fitness", "sport", "antrenament", "comunitate", "atelier"),
        ("exposure", "acquisition"), ("atelier", "demo", "promovare"),
        "Valentin Bosioc — formatul Full Body Ignition",
        "https://valentinbosioc.com/valentinbosioc-fullbodyignition/",
        "Portofoliul public descrie un program de antrenament cu demonstrații și explicații video.",
        "Propune o demonstrație filmată, cu durata, distribuția și drepturile stabilite de ambele părți.",
        "creator",
    ),
)

# Festival talent. A listing documents a programme, not attendance or a contract.
CATALOG += (
    Precedent(
        "MGK666", "Artist · trap", "https://www.mgk666.ro/",
        ("music",), ("costinesti",), ("trap", "rap", "hip", "hop", "concert", "urban", "muzica"),
        ("exposure", "acquisition"), ("scena", "show", "bilete", "promovare"),
        "MGK666 · Arena de Vară Costinești, 2021",
        "https://m.iabilet.ro/bilete-arena-de-vara-costinesti-concert-mgk666-67067/",
        "Anunțul de concert din Costinești prezintă un show de trap pe 21 august 2021.",
        "Cere echipei de booking o ofertă pentru un set live. Separă onorariul de transport, producție și drepturile de filmare.",
        "artist", "solo",
    ),
    Precedent(
        "Killa Fonic", "Artist · trap și hip-hop", "https://globaltalentunited.com/talents/killa-fonic/",
        ("music",), ("costinesti",), ("hip", "hop", "rap", "trap", "concert", "muzica", "festival"),
        ("exposure", "acquisition"), ("scena", "bilete", "promovare"),
        "Killa Fonic · Beach, Please! 2023",
        "https://vip.globalrecords.com/bilete-beach-please-festival-2023-76455/",
        "Programul public al ediției din Costinești îl include printre artiștii români.",
        "Propune un set live cu un teaser filmat. Confirmă separat drepturile de utilizare și perioada de exclusivitate.",
        "artist", "solo",
    ),
    Precedent(
        "Iuliana Beregoi", "Creator · vlog și muzică", "https://globaltalentunited.com/talents/iuliana-beregoi/",
        ("music", "culture"), (), ("muzica", "vlog", "video", "divertisment"),
        ("exposure", "acquisition"), ("scena", "promovare", "video"),
        "Global Talent United · Iuliana Beregoi",
        "https://globaltalentunited.com/talents/iuliana-beregoi/",
        "Agenția descrie proiectele de vlog și activitatea muzicală.",
        "Propune un jurnal video de festival și negociază accesul în culise înainte de filmare.",
        "creator",
    ),
    Precedent(
        "BRomania", "Creator · film și divertisment", "https://globaltalentunited.com/talents/bromania/",
        ("culture",), (), ("film", "video", "vlog", "divertisment", "actor", "cinema"),
        ("exposure", "acquisition"), ("scena", "atelier", "promovare", "video"),
        "Global Talent United · BRomania",
        "https://globaltalentunited.com/talents/bromania/",
        "Agenția descrie activitatea de vlogger, actor, producător și regizor.",
        "Propune un atelier despre producție video, urmat de o discuție cu publicul.",
        "creator",
    ),
    Precedent(
        "Creatza", "Creator · lifestyle și umor", "https://globaltalentunited.com/talents/creatza/",
        ("food", "culture"), (), ("lifestyle", "umor", "vlog", "video"),
        ("exposure", "acquisition"), ("video", "promovare", "comunitate"),
        "Global Talent United · Creatza",
        "https://globaltalentunited.com/talents/creatza/",
        "Portofoliul profesional prezintă un vlog de lifestyle și proiecte video de umor.",
        "Propune un clip scurt despre experiența participanților. Confirmă persoanele filmate și canalele de publicare.",
        "creator",
    ),
    Precedent(
        "Irina Deaconescu", "Creator · lifestyle și modă", "https://globaltalentunited.com/talents/irina-deaconescu/",
        ("food", "culture"), (), ("lifestyle", "moda", "beauty", "vlog", "video"),
        ("exposure", "acquisition"), ("video", "promovare", "comunitate"),
        "Global Talent United · Irina Deaconescu",
        "https://globaltalentunited.com/talents/irina-deaconescu/",
        "Portofoliul descrie proiecte de vlog în zona de modă și lifestyle.",
        "Propune un ghid video de stil pentru eveniment și stabilește ce produse apar și cum sunt marcate.",
        "creator",
    ),
)

# These are event-genre precedents only, not booking pages or rate cards.
_FESTIVAL = "https://beach-please.ro/previous-editions"
CATALOG += tuple(
    Precedent(
        name, "Artist · festival hip-hop / trap", _FESTIVAL, ("music",), ("costinesti",),
        ("hip", "hop", "trap", "festival", "muzica"), ("exposure", "acquisition"),
        ("scena", "show", "bilete"), f"{name} · Beach, Please! 2022", _FESTIVAL,
        f"Arhiva organizatorului menționează {name} în programul din Costinești, într-un context hip-hop și trap.",
        activation, "artist", "solo",
    )
    for name, activation in (
        ("Ian", "Propune un set de seară. Cere durata, necesarul tehnic și o ofertă pentru data aleasă."),
        ("Rava", "Discută despre o apariție live și costul separat al unui clip de anunț."),
        ("Oscar", "Solicită un set adaptat scenei. Clarifică drepturile asupra fragmentelor de concert."),
        ("Bvcovia", "Propune un moment live și o sesiune scurtă de întrebări, cu spațiul și durata stabilite înainte."),
    )
)

CATALOG += (
    Precedent(
        "Manuel Riva", "DJ · melodic house și dance", "https://manuelriva.com/",
        ("music",), (), ("dance", "house", "indie", "electronica", "dj", "club"),
        ("exposure", "acquisition"), ("scena", "show", "promovare"),
        "Manuel Riva · seturi de club și festival",
        "https://manuelriva.com/",
        "Artistul descrie proiectele sale de melodic house și indie dance și publică o secțiune de booking.",
        "Propune un DJ set și verifică durata, echipamentul și intervalul necesar pentru schimbarea scenei.",
        "artist", "dj",
    ),
    Precedent(
        "DJ Project", "Duo de DJ · dance", "https://globaltalentunited.com/talents/dj-project/",
        ("music",), (), ("dance", "dj", "concert", "muzica"),
        ("exposure", "acquisition"), ("scena", "bilete", "promovare"),
        "DJ Project · duo de producători și DJ",
        "https://globaltalentunited.com/talents/dj-project/",
        "Agenția descrie proiectul dance al celor doi DJ și colaborările cu mai mulți soliști.",
        "Cere oferta pentru formula exactă de pe scenă. Confirmă separat vocile invitate.",
        "artist", "dj",
    ),
    Precedent(
        "byron", "Trupă · rock alternativ", "https://overground.ro/roster/byron/",
        ("music", "culture"), ("bucuresti",), ("rock", "alternative", "concert", "festival", "muzica", "simfonic"),
        ("exposure", "acquisition"), ("scena", "show", "bilete"),
        "byron · Minunata lume nouă, 2025",
        "https://overground.ro/roster/byron/",
        "Overground prezintă concertele de festival și spectacolul simfonic al trupei la Sala Palatului din București.",
        "Întreabă despre formatul de festival, instrumentele necesare și timpul pentru proba de sunet.",
        "artist", "band",
    ),
)

# These are public professional pages, not an assertion of representation.
# An event or ticketing site must never be treated as the artist's agent.
PROFESSIONAL_PAGES = {
    row.name: row.website for row in CATALOG
    if row.website.startswith(("https://globaltalentunited.com/talents/", "https://www.mgk666.ro/",
                               "https://manuelriva.com/", "https://overground.ro/roster/"))
}
PROFESSIONAL_PAGES.update({
    "INNA": "https://www.innaofficial.com/contact",
    "Delia": "https://www.deliaofficial.ro/#booking",
    "Irina Rimes": "https://globaltalentunited.com/talents/irina-rimes/",
})

# Each file has corresponding attribution in the web client.
PORTRAITS = {
    "Killa Fonic": "/partner-portraits/artist-killa-fonic.jpg",
    "Delia": "/partner-portraits/artist-delia.jpg",
    "INNA": "/partner-portraits/artist-inna.jpg",
    "Irina Rimes": "/partner-portraits/artist-irina-rimes.jpg",
    "Lidl România": "/partner-portraits/brand-lidl-romania.png",
    "Orange România": "/partner-portraits/brand-orange-romania.png",
    "Banca Transilvania": "/partner-portraits/brand-banca-transilvania.png",
    "Decathlon": "/partner-portraits/brand-decathlon.png",
    "Visa": "/partner-portraits/brand-visa.png",
    "Wizz Air": "/partner-portraits/brand-wizz-air.png",
    "byron": "/partner-portraits/artist-byron.jpg",
    "DJ Project": "/partner-portraits/artist-dj-project.jpg",
    "Mega Image": "/partner-portraits/brand-mega-image.jpg",
    "Carrefour România": "/partner-portraits/brand-carrefour-romania.jpg",
    "Raiffeisen Bank România": "/partner-portraits/brand-raiffeisen-bank-romania.png",
}
