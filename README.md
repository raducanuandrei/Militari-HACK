# SYNQ | HACKSTAGE 2026 · Tema 3: Brand Partnerships

**De la „cu cine să lucrăm?” la „ce le propunem?”.** SYNQ îi ajută pe organizatori, branduri, artiști și creatori să compare parteneriate, să vadă ce informații susțin o recomandare și să pregătească o ofertă înainte de primul mesaj.

**[Preview public: deschide aplicația SYNQ](https://nibiru-sync-preview.vercel.app/#discover)** · [Codul aplicației la commitul de evaluat](https://github.com/raducanuandrei/Militari-HACK/tree/e1ea4143df505ef32772cac3a91df30e16dc09ed/nibiru-sync)

## Ce problemă rezolvă

Căutarea unui partener începe adesea în Google, comparația se mută în foi de calcul, iar propunerea se scrie într-un e-mail. Echipa pierde context la fiecare pas: de ce a ales un candidat, cât ar putea costa colaborarea și ce mai trebuie confirmat. Un concert anterior poate arăta că artistul se potrivește cu formatul, dar nu spune dacă este liber sau cât cere azi. SYNQ păstrează aceste diferențe vizibile când treci de la căutare la ofertă.

## Cum funcționează

1. **Pornești de la un obiectiv.** Alegi ce cauți și completezi contextul: domeniu, locație, perioadă, public și ce poți oferi. Proiectul poate fi o campanie, nu trebuie să fie un eveniment.
2. **Compari strategii înainte să alegi nume.** Pentru același obiectiv poți compara, de exemplu, distribuția în magazine cu o activare la eveniment. Calculatorul de prag pornește de la ipotezele introduse de tine: la un cost de 1.200 € și o contribuție de 10 € per client, ai nevoie de 120 de clienți suplimentari pentru a acoperi costul. Nu e o predicție de vânzări.
3. **Verifici potrivirile.** Explorezi cardurile pentru artiști, branduri sau creatori, apoi deschizi raportul pentru argumente pro și contra, o idee de colaborare, surse și ce rămâne neconfirmat.
4. **Treci din raport în Connect.** Păstrezi partenerul selectat și o invitație editabilă. Poți simula oferta și vedea defalcarea costurilor fără să confunzi suma propusă cu una acceptată sau plătită.

## Ce aduce nou

SYNQ leagă în aceeași decizie **obiectivul, dovezile și termenii comerciali**. Dacă o strategie arată bine, dar nu poți justifica bugetul sau nu ai confirmarea disponibilității, vezi imediat ce întrebare să pui și ce altă abordare ai putea încerca. Iar dacă un artist are un profil de booking verificat și publicat în pilot, tariful și datele vin din acel profil, nu dintr-o estimare AI.

## Worktree pentru evaluare

Ramura de prezentare este [`feat/synq-brag-ready`](https://github.com/raducanuandrei/Militari-HACK/tree/feat/synq-brag-ready). Evaluează codul de la commitul fixat **`e1ea4143df505ef32772cac3a91df30e16dc09ed`**, din directorul **`nibiru-sync/`**, nu prototipul separat din rădăcina repo-ului. Worktree-ul se creează local, dintr-o clonă existentă:

```bash
git fetch origin feat/synq-brag-ready
git worktree add --detach ../synq-review e1ea4143df505ef32772cac3a91df30e16dc09ed
cd ../synq-review/nibiru-sync
```

**Traseu recomandat în demo:** Descoperă → Compară strategii → Caută artiști → deschide un raport → Simulează oferta sau deschide Contact → Connect. În Connect, **Campanii și clasamente → Încarcă exemplul** afișează un dashboard cu date fictive, marcate ca atare. Poți repeta traseul în EN și pe mobil.

| Disponibil în demo-ul public | Implementat pentru pilotul autentificat, nu activ pe linkul public |
| --- | --- |
| Comparație de strategii, catalog cu surse, simulare de ofertă, invitații de editat și copiat, exemplu de dashboard, interfață RO/EN | Mesaje interne între profiluri eligibile, tarife și date publicate de artiști, Gmail cu confirmarea expeditorului, fluxuri private pentru oferte și contracte |

Demo-ul public nu trimite mesaje, nu procesează plăți și nu rulează Gemini live. Nu introduce date confidențiale. Pentru instalare locală, consultă [ghidul B2B](nibiru-sync/docs/B2B.md). Pentru configurarea pilotului, vezi [Connect](nibiru-sync/docs/CONNECT-PILOT.md).

## Video de prezentare

[Vezi clipul de prezentare SYNQ (27 s, MP4, în engleză)](docs/media/synq-prezentare.mp4)

Clipul arată aplicația reală, filmată în preview-ul static al acestei ramuri (commitul 0093cdb), fără cont: brief → cinci opțiuni → raport → pachet și cost → Connect → Campanii și clasamente. Dashboardul folosește exemplul cu date fictive, marcat „Preview · Fictional data”. Bugetul și onorariul din clip sunt valori de test. Clipul nu arată plăți procesate, escrow sau căutare Gemini live.

Credite: fotografia BRomania de pe primul card este de BRomania (Matei Dima), [Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Matei_Dima_-_unboxing_skit.jpg), licență [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Beatul este „Nibiru Sync Reveal”, furnizat de echipă.

## Tehnologii și transparență

React, Vite, TypeScript, FastAPI și SQLite. OpenAI Codex a asistat implementarea și testarea, Gemini a servit ca referință pentru machete, iar ImageGen a generat fundalul de festival. Istoricul Git creditează și Claude Opus 5.5 pentru [structura inițială și motorul determinist Deal Room](https://github.com/raducanuandrei/Militari-HACK/commit/e477ef49a3510ba1b69f394defbe555e38c74229). Catalogul conține precedente publice cu surse și imagini creditate; dashboardul demonstrativ folosește date fictive. Vezi [dependințele și folosirea AI](nibiru-sync/docs/AI_USAGE.md) și [creditele imaginilor](nibiru-sync/apps/web/public/partner-portraits/credits.html).


<details>
<summary>Documentația prototipului anterior: Deal Room</summary>

# Militari-HACK · Deal Room

HACKSTAGE 2026 (12–13 decembrie, București) · pista **Brand Partnerships** (nu JACKPOT).

## Ideea

**Deal Room**: brandul trimite un brief, iar echipa de parteneriate a unui label sau a unei rețele de talente răspunde în câteva minute cu momente verificate și o propunere gata de trimis.

1. **Brief** (AI): textul liber al brandului devine câmpuri editabile (buget, perioadă, oraș, categorie, public 18+, drepturi cerute, exclusivitate). Lângă fiecare câmp apare motivul extragerii.
2. **Compară + Wind Tunnel** (reguli deterministe): fiecare moment (artist sau creator + format + eveniment + drepturi + tarif) primește o stare: **Eligibil / Respins: exclusivitate / Neconfirmat: drepturi / Peste buget / Blocat: public sub 18 ani / Indisponibil**, plus motivul. Slider-ul de buget și comutatoarele recalculează live. Dacă nu trece nimic, apare **„Niciun pachet confirmat”** și ce trebuie schimbat. Prețul include drepturile: paid 30 de zile +20%, 90 de zile +35%, perpetuu +75%, plus prima de exclusivitate.
3. **Propunere + teaser**: AI-ul redactează propunerea editabilă (preț defalcat, clauze de exclusivitate și drepturi, marcarea „Publicitate” și nota CNA 116/2026). Butonul „Generează teaser” cheamă modulul MP3/MP4 și atașează un 9:16 al livrabilului. Nimic nu se trimite automat.

Regula de bază: **AI-ul extrage și scrie, regulile decid.** AI-ul nu schimbă niciodată o stare de eligibilitate. Detalii, piață și surse: [docs/PLAN.md](docs/PLAN.md).

## Paleta de culori (obligatorie pentru toată echipa)

Eșantionată din imaginea de referință (fluid violet / verde acid pe negru).

| Token | Hex | Rol |
|---|---|---|
| `--bg` | `#040308` | fundalul aplicației |
| `--surface` | `#25034E` | carduri, panouri, input-uri |
| `--violet` | `#7303EF` | violet principal: suprafețe active, butoane secundare pline, borduri de selecție |
| `--violet-bright` | `#8C0DFC` | violet luminos: gradientul din hero, hover, focus |
| `--acid` | `#2FFE00` | verde acid: **doar** CTA-ul principal și starea „Match confirmat” / Eligibil |
| `--sky` | `#78B3CF` | reflex albastru: hero, linkuri, informații secundare |

Neutre derivate pentru text (nu apar în imagine, le-am adăugat pentru lizibilitate): `--text #F4F1FF`, `--text-muted #B8B0D6`.

**Reguli de folosire:**
- **Gradientul (`--violet` → `--violet-bright`) și reflexul `--sky` apar doar în hero.** Restul interfeței stă pe `--bg` și `--surface`, ca să nu concureze cardurile între ele.
- **Verdele acid înseamnă „confirmat / acțiunea principală” și nimic altceva.** Un singur CTA verde pe ecran. Textul de pe verde e `--bg` (contrast 15:1).
- **Violeții nu se folosesc ca text pe fundal închis.** Au contrast 2,9:1 și 3,5:1, sub pragul WCAG de 4,5:1. Ca fundal pentru text alb sunt în regulă (`#FFFFFF` pe `--violet` dă 7:1).
- Textul obișnuit e `--text` (18:1 pe `--bg`), cel secundar `--text-muted` (10:1). `--sky` merge și ca text (9:1).
- Stările negative (respins, peste buget, blocat) **nu primesc culori noi stridente**. Folosesc `--text-muted`, o iconiță și motivul scris, ca verdele să rămână singurul semnal puternic.
- Focus vizibil: un inel `--violet-bright` de 3 px. Respectăm `prefers-reduced-motion`.

## Stack

- `apps/web`: React + Vite + TypeScript. Regulile sunt funcții pure în `src/engine`, testate cu vitest.
- `backend`: Python + FastAPI. Extragerea brief-ului și redactarea propunerii cu LLM, adaptorul pentru modulul media. Cheile stau doar în `backend/.env`.
- Login cu Auth0. Flag-ul `AUTH_DISABLED=true` pornește demo-ul fără login.

```powershell
cd apps/web; npm install; npm run dev
```

```powershell
cd apps/web; npx vitest run
```

## Reguli de echipă (regulamentul HACKSTAGE, art. 5.2)

- Tot codul se scrie în timpul evenimentului (12.12, 10:00 → 13.12, 10:00), în acest repo, cu commit-uri datate. Nu copiem cod scris înainte.
- Biblioteci open-source: da, cu licența respectată. Le trecem în `docs/AI_USAGE.md`, împreună cu instrumentele AI și ce a fost generat cu AI.
- Toate datele din demo sunt fictive și marcate **[DATE DEMO FICTIVE]**. Fără muzică, logo-uri sau artiști reali fără drepturi.
- Predarea (link repo + demo) se face până pe **13.12, ora 10:00**.

</details>
