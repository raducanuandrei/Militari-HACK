# Militari-HACK: planul verificat, pista Brand Partnerships

Verificat pe 12.12.2026 pe hackstage.ai și în regulamentul oficial (hackstage.ai/rules). **Nu facem JACKPOT.** Provocarea e **Brand Partnerships**: „Brands, creators and campaigns, working better together.” Modulul MP3/MP4 intră doar ca unealtă în fluxul de deal, nu ca produs în sine.

## 1. Ce spune site-ul

- **Organizatorul e Global Records Group**: Global Records, NIBIRU, Beach, Please!, Selly Media Network, Vidra Productions, WBT, Honua Music Group, The Drop. Scopul declarat e recrutarea (art. 1.9). Câștigă un produs pe care *ei* l-ar folosi.
- **Tema**: „grows audience, engagement or views, or gives **our artists, talents and clients** a better service.” Pentru noi, „clients” înseamnă brandurile, iar „artists, talents” înseamnă artiștii și creatorii din roster.
- **Folosirea AI e obligatorie.**
- **Juriul (14 oameni)**: Ștefan Lucian (CEO Global Records), **Alex Coțofană (Head of Marketing, Global Records)**, **Andrei Șelaru (CEO Beach, Please!)**, Mihai Ionică (web dev Nibiru / Beach, Please!), Alexandra Crăciunescu (Global Records), The Motans, Alex Cotoi, Alexandra Hash (Vidra), Claudiu Ilioiu (WBT), fondatorii Bible Chat, Andrei Pitiș (Genezio) și Dan Oros (Google). Cei îngroșați vând zilnic parteneriate cu branduri.
- **Jurizarea (art. 6.2)**: Impact 30%, Funcționalitate 25%, Originalitate 20%, Aplicabilitate 15%, Prezentare 10%. Note de la 1 la 4; sub media 2,5 nu se dă premiu.
- **Calendarul**: se construiește de sâmbătă 10:00 până duminică **10:00**, iar predarea are același termen. Echipa de evaluare intermediară trece pe la echipe noaptea și alege **maximum 11 finaliști**. Demo-ul are **4 minute**, plus 3 minute de întrebări.
- **Art. 5.2**: nu poate fi folosit codul scris înainte de Eveniment pentru provocarea aleasă. Ideile, schițele și cercetarea sunt permise. În descrierea proiectului declarăm bibliotecile, instrumentele AI și ce a fost generat cu AI.

## 1b. Piața (verificată pe 12.12.2026)

- **Mărime**: influencer marketingul din România e la **121 mil. €** în 2026 (+8%). Bugetele merg 58% pe Instagram, 35% pe TikTok, 6% pe YouTube. ~1 din 10 postări pe Instagram e sponsorizată (MOCAPP × HypeAuditor, via [Revista Biz](https://www.revistabiz.ro/piata-de-influencer-marketing-din-romania-atinge-un-nou-maxim-istoric-121-de-mil-de-euro/)).
- **Organizatorul e chiar piața noastră.**
  - Global Records are un model 360 și ~40 mld. de stream-uri ([MBW](https://www.musicbusinessworldwide.com/with-40bn-streams-75m-revenues-last-year-and-double-digit-growth-forecast-for-2026-romanias-global-records-is-redefining-indie-success-in-central-and-eastern-europe-inna-minelli/)).
  - **Global Talent United** e agenția lor de endorsement, cu 200+ talente și 600+ campanii pe an ([Forbes RO](https://www.forbes.ro/global-talent-united-derulat-peste-600-de-campanii-de-endorsement-ultimul-87888); cifra e veche).
  - **The Drop** e divizia artiști × branduri, lansată în 2024 ([Business Review](https://business-review.eu/business/media-marketing/global-records-launches-the-drop-a-special-projects-division-for-artists-and-brands-261217)).
  - Beach, Please! a avut 600.000+ participanți ([G4Media](https://www.g4media.ro/beach-please-intra-in-istorie-peste-600-000-de-participanti-cea-mai-mare-editie-de-pana-acum-si-inceputul-unei-noi-ere-la-nibiru.html)). Precedentul Selly × eMAG Genius la Beach, Please! ([StartupCafe](https://startupcafe.ro/selly-emag-proiecte-nibiru-beach-please-beneficii-abonati-genius-99563)).
- **Durerea** (studiul IAB, citat secundar, deci indicativ): fricțiunea în deal-urile cu creatori vine din **drepturile de utilizare 61%, exclusivitate 48%, revizia juridică 43%, paid amplification 35%**. Măsurarea e cea mai nerezolvată problemă, la 67%. Taxele de utilizare adaugă de obicei +20–50% la tarif, iar drepturile perpetue +50–100% ([Influencers Time](https://www.influencers-time.com/usage-rights-top-friction-list-brands-must-scope-before-sign/)).
- **Utilizatorul** e account managerul de parteneriate dintr-un label sau rețea de talente (tip The Drop / GTU). **Cumpărătorul** e brand managerul sau agenția. **Avantajul**: răspuns la brief în minute, cu drepturi, exclusivitate și CNA verificate și prețul cu drepturi calculat transparent.
- **Stack ales**: React + Vite + TS (regulile ca funcții pure, testate cu vitest) și Python/FastAPI (AI și adaptorul media, lângă modulul colegului). Login cu Auth0, cu flag `AUTH_DISABLED` pentru demo.

## 2. Verdictul asupra planului Gemini

| Punct | Verdict | Ce schimbăm |
|---|---|---|
| Pista Brand Partnerships, Sponsor Exchange (momente în loc de Gold/Silver) | **Bun, păstrăm** | Un moment = artist sau creator + format + dată sau eveniment + fereastră de drepturi + preț. |
| Campaign Wind Tunnel (slider → „Niciun pachet confirmat”) | **Bun, e elementul spectaculos** | Îl extindem cu comutatoare: categorie (de exemplu alcool → doar public 18+), drepturi cerute, dată. |
| AI doar pentru extragerea brief-ului, reguli deterministe pentru eligibilitate | **Corect ca separare** | AI-ul mai explică potrivirea și scrie propunerea și hook-ul teaserului. Regulile decid. |
| Nișa: promoteri indie/nightlife din Militari | **Țintă greșită pentru juriul ăsta** | Vânzătorul e label-ul sau agenția cu roster: artiști, creatori, momente de festival. Cumpărătorul e brand managerul sau agenția lui. Exact asta fac Global Records, Selly și Beach, Please!. |
| Teaser MP4 „opțional, la final” | **Locul e bun, rolul e prea mic** | Teaserul atașat propunerii arată brandului livrabilul *înainte* de semnare. Nu e conținut pentru artist, e un instrument de vânzare. |
| Demo de 60–90 s | **Greșit** | Avem 4 minute. |
| Decizia CNA 116/2026 | **Confirmată** (presă de specialitate) | Adoptată pe 24.02.2026, în MO pe 28.08.2026, în vigoare de la 27.09.2026. Se aplică doar dacă sunt îndeplinite **cumulativ** trei condiții: ≥100.000 urmăritori (pot fi cumulați), ≥24 de materiale în 12 luni și un beneficiu economic. Devine regulă în motor: creatorul notificat la CNA + marcarea publicității obligatorie. |
| Matricea de competitori cu prețuri | **Neverificată, nu intră în pitch** | SponsorKnot nu apare în căutări independente. Spunem doar: „există marketplace-uri de sponsorizări și platforme de influenceri; niciuna nu verifică deal-ul înainte de semnare și nu arată livrabilul pe loc”. |

## 3. Produsul: **Deal Room**

**Brandul trimite un brief. Label-ul răspunde în câteva minute cu momente verificate (buget, exclusivitate, drepturi, CNA) și cu o propunere care are deja un teaser 9:16 al livrabilului.**

1. **Brief** (AI): brandul lipește un text liber sau un PDF. AI-ul extrage câmpurile editabile: buget, perioadă, categorie, public, ton, drepturi cerute (organic / paid usage, câte zile), restricții. Fiecare câmp vine cu motivul extragerii.
2. **Compară momente + Wind Tunnel** (reguli deterministe): un roster demo de momente. Fiecare card are o stare: **Eligibil / Respins: exclusivitate / Neconfirmat: drepturi / Peste buget / Blocat: public sub 18 ani**, plus motivul exact. Slider-ul de buget și comutatoarele recalculează live; dacă nu trece nimic, apare **„Niciun pachet confirmat”** și ce ar trebui schimbat ca să treacă ceva.
3. **Propunere editabilă + teaser**: AI-ul scrie propunerea (moment, preț, clauza de exclusivitate, fereastra de drepturi, marcarea publicității, livrabilele, dovezile de livrare). Butonul **„Generează teaser”** cheamă modulul MP3/MP4 al colegului cu piesa, fragmentul, brandul, hook-ul și eticheta „Publicitate”, și atașează MP4-ul. Exportul e local (PDF/JSON). **Nimic nu se trimite automat.**

**De ce câștigă:**
- **Impact**: brandul primește un răspuns verificat în minute, nu în zile. Artistul și creatorul primesc deal-uri fără conflicte descoperite târziu. Label-ul închide mai repede.
- **Funcționalitate**: regulile sunt deterministe și testate, iar randarea teaserului e reală.
- **Originalitate**: verificarea înainte de semnare (exclusivitate, drepturi, CNA, 18+) plus teaserul livrabilului în propunere. Nu „AI matching”.
- **Aplicabilitate**: e un instrument intern pentru echipa de parteneriate a unui label cu roster, deci n-are nevoie de lichiditate de marketplace.

**Prețul cu drepturi** (determinist, coeficienți [DEMO]): tariful de bază × (organic 0%, paid 30 de zile +20%, paid 90 de zile +35%, perpetuu +75%) + prima de exclusivitate pe categorie.

**Ce tăiem**: plăți și escrow, semnătură electronică, CRM, e-mail automat, integrări live cu rețelele sociale, măsurarea post-campanie (faza 2), Sponsor Swarm, Brand Fusion, Unlock the Night, Deal Relay.

## 4. Modulul MP3/MP4: integrare cu legătură minimă

- **Fluxul pentru artiști rămâne intact**: rută, ecrane și stocare separate.
- **Contractul de legătură** (singurul punct de contact): Deal Room trimite `{ trackId, segmentStartMs, segmentEndMs, brandName, hookText, adLabel: "Publicitate", aspect: "9:16" }` și primește `{ status, mp4Url }`. Fără alte dependențe.
- **Plan B**: dacă randarea nu e stabilă la demo, atașăm un MP4 pre-randat cu același contract. Dacă nici asta nu merge, apare blocul „Specificație teaser 9:16” (durată, hook, fragment, clauza de drepturi, storyboard). Demo-ul funcționează complet și fără clip.
- **Drepturi**: doar muzică proprie sau liberă de drepturi; brandurile și artiștii din demo sunt fictivi și marcați [DATE DEMO]. Eticheta de publicitate apare pe video.
- **Art. 5.2**: folosim doar codul scris de coleg după 12.12, ora 10:00, în acest repo, cu commit-uri datate. Copia veche din `A:\Hackstage` (fișiere din 12.12, 01:17–03:13) nu intră în proiect. Dacă vrem ceva din ea, întrebăm întâi un mentor sau hello@hackstage.ai.

## 5. Demo-ul de 4 minute

- **0:00–0:30 Problema**: deal-urile brand × artist merg prin PDF-uri și WhatsApp. Exclusivitatea și drepturile se descoperă după ce s-a promis, iar brandul vede livrabilul abia după semnare.
- **0:30–1:10 Brief**: lipim brief-ul unui brand fictiv de băutură energizantă. AI-ul extrage câmpurile, corectăm unul live.
- **1:10–2:20 Wind Tunnel**: apar 4 carduri cu stări diferite. Coborâm bugetul și apare „Niciun pachet confirmat”, cu explicația. Pornim „paid usage 90 de zile” și un moment trece în „Neconfirmat: drepturi”. Revenim.
- **2:20–3:30 Propunere + teaser**: alegem momentul eligibil. AI-ul scrie propunerea, apăsăm „Generează teaser” și apare MP4-ul 9:16 cu eticheta „Publicitate”. Exportăm.
- **3:30–4:00 Închidere**: pentru cine e (echipa de parteneriate a unui label sau a unei rețele de creatori) și ce urmează.

## 6. Împărțirea pe 2 oameni (până duminică la 10:00)

| Interval | Om 1: reguli + AI | Om 2: frontend + integrare media |
|---|---|---|
| acum–14:00 | schema de date (momente, branduri, exclusivități, drepturi), motorul de reguli + teste pe toate stările | scaffold-ul, design system-ul, ecranul Brief |
| 14:00–19:00 | extragerea brief-ului cu AI (output structurat + motive), explicația potrivirii | ecranul Compară momente cu Wind Tunnel |
| 19:00–20:00 | **flux cap-coadă funcțional, chiar dacă e urât** (vin evaluatorii intermediari) | idem |
| 20:00–02:00 | propunerea generată cu AI și editabilă, exportul | butonul „Generează teaser” legat de modulul MP3/MP4, cu plan B |
| 02:00–07:00 | stabilizare, cazuri-limită în reguli | finisare, modul offline, MP4 pre-randat de rezervă |
| 07:00–10:00 | README cu declarația AI și bibliotecile, acces juriu la repo | video demo de rezervă, repetiții, **predarea înainte de 10:00** |

## 7. Întrebări pentru mentori

1. Echipa de parteneriate de la Global Records sau Selly ar folosi asta intern, ca să răspundă brief-urilor, sau ar vrea un portal deschis brandurilor?
2. Ce blochează mai des un deal: exclusivitatea, drepturile de paid usage sau timpul până la primul draft creativ?
3. Un teaser generat în propunere ajută la vânzare sau riscă să fie luat drept livrabilul final?

## Surse

- hackstage.ai și hackstage.ai/rules (citite pe 12.12.2026)
- Decizia CNA 116/2026: [Wall-Street.ro](https://www.wall-street.ro/articol/media-and-advertising/influencerii-intra-sub-lupa-cna-cine-trebuie-sa-si-declare-canalul.html), [Financiarul](https://financiarul.ro/justitie/canalele-cu-peste-100-000-de-urmaritori-pot-intra-sub-regulile-cna/), [Profit.ro / Filip & Company](https://profit.ro/legal/filip-company-noi-reguli-pentru-creatorii-de-continut-ce-trebuie-sa-stii-daca-monetizezi-un-canal-de-social-media-22704141), [Mobilissimo](https://www.mobilissimo.ro/stiri-diverse/piata-influencer-marketingului-din-romania-ajunge-la-121-de-milioane-de-euro-intra-in-vigoare-noile-reguli-cna). Textul deciziei de pe cna.ro nu a fost citit direct.
