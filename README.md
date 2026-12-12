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
