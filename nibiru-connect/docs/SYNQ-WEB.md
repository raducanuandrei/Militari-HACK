# SYNQ: integrarea web

**Bază Git:** Radu, `feature/connect-hub-isolated`, `24d7af1`. Aplicația integrată este în `nibiru-connect/`. Donor pentru profiluri, acces și module: `release/synq-v1`. Nu porni și vechiul `nibiru-sync/` pentru acest test. `NibiruSync.html` rămâne demo-ul arhivat, nu este buildul autentificat.

## Login și Discover

Pe web, utilizatorul alege rolul, obiectivul și, opțional, nișa și orașul. Rezumatul arată destinația din Discover. După autentificare poate porni căutarea din Potriviri sau din catalogul de festivaluri. Orașul preferat influențează ordinea precedentelor documentate. Preferințele se pot modifica în Discover și Profil. Pentru un cont cu preferințe deja salvate, autentificarea le păstrează.

Auth0 Universal Login primește ecranul dorit și limba aplicației. Activează româna și engleza în tenantul de staging pentru aceleași limbi și pe ecranul găzduit. Verifică separat crearea contului și recuperarea parolei pe conexiunea Auth0 folosită de staging.

## Abonamente

SYNQ Free și SYNQ Pro sunt disponibile în pagina Abonament după autentificare. Pentru prețuri, staging, webhooks, Customer Portal și lansarea live, vezi [configurarea Stripe pentru SYNQ](SYNQ-STRIPE.md).

## Fluxul de probă

1. **Artist:** intră în cont, salvează profilul privat, apoi publică separat un alias, serviciul și tariful. Profilul privat nu intră în căutare.
2. **Brand:** caută după nume și rol în *Membri SYNQ*, deschide rezultatul și trimite un mesaj. În Connect propune un tarif, livrabilele, termenul, drepturile și exclusivitatea.
3. **Artist:** răspunde cu o contraofertă. Brandul acceptă exact ultima versiune primită. În *Campanii* ambele părți găsesc același dosar. Reîncarcă pagina și verifică termenii.
4. **Cont neimplicat:** nu găsește conversația sau dosarul în contul său. Testează și RO/EN, desktop și laptop îngust.
5. Dosarul conține termenii agreați, **nu** o semnătură electronică. Finance calculează scenarii; Insights nu inventează livrări, plăți sau rezultate. Un acord per conversație în această etapă.

## Pornire

Din `nibiru-connect/`, cu Node, Python și backendul/frontendul la aceeași origine:

```sh
npm --prefix apps/web ci
npm --prefix apps/web run build
python -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
AUTH_DISABLED=true .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Comanda de mai sus pornește numai demo-ul local; pentru a parcurge traseul cu două conturi reale folosește un staging autentificat.

Staging autentificat: HTTPS, aplicație Auth0 Web, callback exact `/api/v1/callback` la domeniul ales, `AUTH_DISABLED=false`, `SESSION_SECRET` și credențialele Auth0 ca secrete în mediul de server. Setează `NIBIRU_OFFERS_DB` la un fișier SQLite sub un volum privat persistent; o singură instanță. Nu folosi date de producție la test; nu încărca un fișier SQLite sau un `.env` în Git. Migrarea la Postgres, rezerve/backup/restore și configurarea live a identității sunt separate.

Catalogul documentat și membrii listați nu necesită Gemini. În modul online, Wikidata identifică profilurile, iar Gemini le ordonează și explică potrivirea. Acest clasament nu confirmă disponibilitatea, prețul sau interesul. Pentru pilotul web: cheie nouă ca secret `GEMINI_API_KEY`, un model acceptat de proiectul Google și Google Search, lista internă de conturi permise, date de contact publice pentru cererile Wikidata și limite server-side. Flagul `NIBIRU_ENABLE_GEMINI` rămâne oprit până la verificarea acestor condiții. Nu publica endpointul de research fără limite comune durabile. Nicio plată, niciun e-mail, nicio semnătură nu se efectuează prin fluxul de probă.

### Test automat cu browser local

Testul `qa/browser-flow.example.cjs` cere Chromium, pachetul `playwright-core` și o instanță locală pornită cu `qa/test-server.py`. Fixture-ul generează sesiuni fictive, pornește numai pe loopback și nu contactează furnizori externi. Folosește `SYNQ_TEST_ORIGIN=https://127.0.0.1:38714`, un director temporar gol în `SYNQ_TEST_SESSION_DIR`, o pereche TLS strict locală în `SYNQ_TEST_TLS_KEY` și `SYNQ_TEST_TLS_CERT`, plus `CHROMIUM` către executabil. Rulează buildul web, pornește fixture-ul, apoi rulează testul într-un director temporar pentru capturi. Rulează și `qa/onboarding-flow.example.cjs` pentru traseele RO/EN, preferințe și catalogul de festivaluri. Nu folosi fixture-ul pe un server accesibil de pe internet.

### Vercel preview

- Keep the existing public alias on the old deployment until this candidate
  passes authentication and data persistence checks. Use `nibiru-connect/`
  as the deployment root; run the Vite build before serving the Python app.
- Scope `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`,
  `AUTH0_CALLBACK`, `SESSION_SECRET`, `TURSO_DATABASE_URL`,
  `TURSO_AUTH_TOKEN` to the intended Vercel environment. Keep secrets server-side.
  Register the exact tested HTTPS callback in Auth0, never wildcard callbacks.
  Leave demo mode and Gemini disabled.
- Use an empty, isolated test database. The Vercel runtime does not fall back
  to local disk when remote storage is missing. The SQLite configuration above
  is only for local or persistent single-instance environments.
- Before moving the public alias, verify actual Auth0 registration/sign-in,
  two consenting test accounts through profile/listing/chat/accepted offer,
  isolation from unrelated accounts, and retention across an independent
  deployment. Do not copy production data into preview.

### Cercetare comparativă pentru artiști

Vezi [planul de cercetare și verificare a surselor](MATCH-RESEARCH.md).
