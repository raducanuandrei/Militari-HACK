# SYNQ

**Integrarea web:** [Ghidul curent pentru echipă](docs/SYNQ-WEB.md). Secțiunile de mai jos descriu demo-ul original, cu date fictive.

**[DATE DEMO FICTIVE]**

## Demo rapid

Deschide [NibiruSync.html](./NibiruSync.html) pe GitHub, descarcă fișierul cu **Download raw file** și deschide copia locală în browser. Include imaginile și cele două teasere demonstrative. Profilurile Brand, Artist și Festival funcționează fără instalare. Pentru AI, Auth0, import PDF și randare video dinamică folosește instrucțiunile din secțiunea „Aplicația integrată”.

Pentru dezvoltare, pornește din directorul `nibiru-connect/`. Proiectul de aici este independent de aplicația echipei din rădăcina repository-ului.

HACKSTAGE 2026 (12–13 decembrie, București) · pista **Brand Partnerships** (nu JACKPOT).

## Ideea

**Nibiru Sync**: brandul trimite un brief, iar echipa de parteneriate a unui label sau a unei rețele de talente răspunde în câteva minute cu momente verificate și o propunere gata de trimis.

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

## Aplicația integrată

Din rădăcina proiectului, cu Node 24, npm și Python 3.12 în PATH, în PowerShell

```powershell
npm --prefix apps/web ci
npm --prefix apps/web test
npm --prefix apps/web run build
python -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
if (!(Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
backend/.venv/Scripts/python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Deschide http://127.0.0.1:8000. Folosește doar date fictive. Modul demonstrativ rulează local. Brand compară întregul portofoliu. Artist pregătește oferta lui Vlad Noir, iar Festival caută sponsorizări pentru Nocturne Sessions. Profilurile demo personalizează textul, câmpurile, selecția momentelor și indicațiile pentru AI. Nu acordă permisiuni distincte. În demo, profilul, echipa, setările și campaniile se salvează în localStorage separat pentru fiecare rol. Funcțiile demo nu trebuie folosite cu date reale. Modul conectat actual este descris în ghidul SYNQ Web.

Pentru test, intră cu profilul Brand, citește exemplul Nordic Spark și continuă la momente. Coboară bugetul la minim, revino la 5.000 €, apoi creează propunerea și generează teaserul. Fișierul MP4 poate fi descărcat separat. PDF-ul se obține din dialogul de imprimare. Importul acceptă PDF cu text până la 5 MB, 20 pagini și 30.000 caractere.

### Servicii opționale în backend/.env

- AUTH_DISABLED=true pentru demo. Pentru Auth0 folosește false, domeniul fără protocol, ID-ul și secretul unei aplicații web, un SESSION_SECRET aleator și AUTH0_CALLBACK cu adresa HTTPS a serverului urmată de /api/v1/callback, înregistrată și în Auth0. Logout închide sesiunea aplicației. Servește frontendul și API-ul de pe aceeași origine.
- LLM_URL este adresa completă a unui endpoint Chat Completions compatibil cu JSON, împreună cu LLM_MODEL și LLM_API_KEY. La cerere, textul ajunge la furnizor. Verifică fiecare câmp și conceptul generat. Nota CNA reproduce regulile demo ale proiectului.
- MEDIA_URL primește contractul din docs/PLAN.md. În lipsa sa, backendul creează un MP4 360×640 cu o buclă audio sintetizată local. Fișierele rămân în backend/media. Fără server, demo-ul HTML separat folosește clipuri prerandate pentru Nordic Spark.
- [Instrumente AI și biblioteci](docs/AI_USAGE.md)

### Navigare și date demo

- **Sumar** arată campaniile active, bugetul rămas, activitatea și un rezumat al sponsorilor din sezonul anterior. Fiecare rol are o campanie fictivă de pornire.
- **Potriviri** păstrează decizia motorului din main. Butonul de salvare păstrează textul editat și specificația teaserului. Descarcă MP4 separat.
- **Campanii** permite filtrarea, modificarea stării și redeschiderea. „Editează propunerea” actualizează oferta existentă la salvare. „Reia comparația” pregătește o copie. Sumarul scade din buget doar ofertele active.
- **Clasament** prezintă sponsorii în funcție de festival, zi și indicator, cu export CSV. EMV, ROI, afișările, timpul pe ecran și evoluția folosesc date fictive. În fila Talente poți ordona artiștii și creatorii după urmăritori sau materiale publicate.
- **Profil** gestionează identitatea afișată, bugetul și simulări locale pentru echipă, roluri, integrări și documente. Istoricul păstrează ultimele 20 de acțiuni. Nu trimite invitații și nu procesează plăți. Creditele AI sunt un contor demonstrativ pe sesiune.

### Versiune portabilă

După build, rulează din rădăcină `python scripts/offline.py NibiruSync-local.html`. Opțional adaugă `--tracks cale/track1.mp4 cale/track2.mp4` pentru cele două clipuri aprobate Nordic Spark. Fără clipuri se afișează specificația. Deschide HTML direct în browser. Nu necesită server, cont sau chei. AI, importul PDF și randarea dinamică necesită backendul.

## Connect Hub

Deschide `NibiruSync.html` în browser. Alege Brand, apoi „Citește brief-ul”, „Vezi momentele potrivite”, „Contact Partner” și „Mesaj intern”. În Connect, folosește Asistent AI, editează ciorna și trimite mesajul. Trimite prima propunere. După solicitarea simulată, apasă „Revizuiește”, alege drepturile paid 30 și trimite v2. Verifică prețul și etapa Accepted în Campanii. Starea administrativă a campaniei se schimbă separat, prin controlul existent. Acceptarea din Connect nu este o semnătură electronică.

Pentru a testa acțiunile destinatarului, deschide conversația inițială cu Ioana Pixel. Poți accepta, refuza, cere modificări sau propune o altă combinație de drepturi și exclusivitate. Tariful rezultă din motorul comercial. O întâlnire simulată primește o sugestie cu 30 de minute mai târziu. Fișierul ICS se importă manual. Atașamentele libere sunt fișiere text UTF-8 de maximum 16.000 de octeți, cu nume simplu. Propunerile au descărcare Markdown separată.

În modul demo, mesajele fictive sunt separate după profil în localStorage, sub cheia `nibiru:connect:1:<rol>`. Persistența fișierelor locale depinde de browser. Sugestiile de revenire apar imediat în simulare și după 48 de ore în modul autentificat. Poți închide sugestia pentru sesiunea curentă. Folosește numai date fictive în demo. Opțiunea de e-mail extern poate deschide aplicația reală de e-mail după confirmare.

### Configurarea serverului

1. Rulează `npm --prefix apps/web ci` și `npm --prefix apps/web run build`. Comanda compilează și motorul TypeScript în `backend/generated`. La instalare păstrează acest director lângă server și Node 24 în PATH. Recompilează după modificări ale regulilor. Pentru dezvoltare poți rula separat `npm --prefix apps/web run connect`.
2. Configurează Auth0, HTTPS, SESSION_SECRET și `AUTH_DISABLED=false` conform secțiunii de mai sus. Reautentifică sesiunile anterioare pentru a obține identificatorul stabil Auth0. Completează `CONNECT_DIRECTORY` cu un obiect JSON care asociază fiecare nume aprobat de brand, talent sau eveniment cu valoarea sa Auth0 `sub`. Administratorul verifică aceste asocieri. Numele de afișare din browser nu acordă acces. Fără asociere, accesul la crearea conversației este refuzat.
3. Setează `CONNECT_DB` la o cale SQLite privată persistentă. Implicit se folosește `backend/connect.sqlite3`. Serverul salvează instantaneul campaniei și jurnalul conversației între cei doi membri. Restul contului păstrează comportamentul anterior. Destinatarul vede conversația după prima acțiune trimisă și primește doar termenii comerciali partajabili, fără plafonul intern al brandului. Sursa brută a brief-ului și textul propunerii netrimise rămân private. Interfața sincronizează mesajele la 10 secunde.
4. Pentru SMTP cu TLS implicit, setează SMTP_HOST, SMTP_PORT (implicit 465), SMTP_FROM și, dacă sunt necesare, SMTP_USER și SMTP_PASSWORD în mediul serverului. Adresa profesională este introdusă manual și confirmată de utilizator după verificare. Aplicația verifică formatul, fără validarea externă a căsuței. Confirmă separat trimiterea. SMTP poate include oferta JSON. Acceptarea de către serverul SMTP nu confirmă livrarea. Dacă SMTP lipsește, clientul semnalează că trimiterea nu este disponibilă și nu deschide un client de email. Nu există sincronizare cu inboxul extern.

Rutele sunt sub `/api/v1/connect`. GET listează conversațiile proprii, POST creează sau redeschide o conversație. POST pe `/{id}/actions`, `/{id}/draft` și `/{id}/email` verifică apartenența. Trimiterea externă este rezervată proprietarului canalului extern. SQLite și rularea Node pe acțiune sunt destinate unui singur server cu trafic redus.

### Verificare

După build, rulează `npm --prefix apps/web test`, `npm --prefix apps/web run lint` și `python -m unittest backend.test_main backend.test_connect`. Pentru testul opțional al HTML-ului reconstruit instalează Playwright pentru Python și Chromium, apoi rulează `python scripts/check_connect.py`. Variabila CHROMIUM permite alegerea executabilului local.
