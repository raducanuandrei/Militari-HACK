# Nibiru Sync — parteneriate pentru evenimente

Punctul de plecare este commitul `b62f0ee` al lui raducusin. Aplicația din rădăcina repository-ului și versiunea HTML offline originală nu sunt modificate. Noul flux de parteneriate este implicit în aplicația integrată React + FastAPI.

## Rulează local
Din directorul `nibiru-sync`:

```sh
npm --prefix apps/web ci
npm --prefix apps/web run build
python -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
AUTH_DISABLED=true .venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000 --no-access-log
```

Deschide http://127.0.0.1:8000. Pe Windows folosește executabilul din `.venv/Scripts/` și setează `$env:AUTH_DISABLED="true"` în shell. Acest mod este strict pentru test local; nu-l publica pe internet. Pentru autentificare folosește configurația Auth0 existentă și același origin HTTPS pentru aplicație și API.

## Traseu
1. Alege Branduri, Artiști sau Creatori, apoi definește evenimentul, publicul, obiectivul și ce poți aduce.
2. Compară potriviri cu exemple publice citabile. Un precedent nu confirmă disponibilitatea, intenția sau interesul unui sponsor. Consultă [documentația căutării](B2B_DISCOVERY.md) și [planul de activare pentru live](RESEARCH_RELEASE.md).
3. Vezi zona de acord calculată din ipotezele introduse de tine. Valorile nu sunt predicții. Un rezultat atribuit unei campanii nu dovedește că a fost incremental.
4. Generează un link pentru partener și păstrează accesul de organizator separat. Răspunsurile se salvează pe același server; nu se trimite nimic fără confirmarea utilizatorului. Linkul conferă acces oricui îl are; nu include date confidențiale ale echipei. Linkul localhost funcționează numai pe mașina serverului; un pilot extern necesită găzduire HTTPS și stocare persistentă.

## Limite
Fluxul propune parteneri pentru activări și colaborări. Nu include rezervări confirmate, clipping, plăți sau marketing automat. AI-ul nu calculează profitul și nu inventează rate de conversie. Accesul prin link nu constituie semnătură sau contract. Cazurile publice sunt folosite ca exemple cu link, nu ca parteneriate Nibiru Sync.

Într-un pilot extern, configurează `NIBIRU_OFFERS_DB` pe volum privat persistent și nu înregistra URL-urile endpointurilor de răspuns și administrare în jurnalele serverului, proxy-ului sau aplicației (conțin chei de acces). Linkul destinatarului expiră după 14 zile și acceptă un răspuns.

### Urmărire și follow-up
„Urmărește brief-ul” salvează filtrele de căutare (fără textul despre public sau contribuție) și arată în Alerte candidați noi din catalog când redeschizi aplicația. Follow-up-ul e un semnal în aplicație la data aleasă, nu o notificare push sau un mesaj trimis. Nu verifică Gemini în fundal. Configurează `NIBIRU_WATCH_DB` pe volum privat la găzduire; în demo, datele sunt izolate în sesiunea browserului. Un restart al serverului demo poate invalida sesiunea.

Fotografiile din carduri sunt folosite numai după verificarea identității și a dreptului de folosire; [creditele](../apps/web/public/partner-portraits/credits.html) fac parte din aplicație. Gemini poate indica o sursă foto în raportul solicitantului, dar imaginea și linkurile sale nu sunt extrase automat pentru catalog sau linkurile de ofertă.

Pentru artiștii cu lansări verificate, raportul include linkuri directe la piesele de pe YouTube. Nu găzduim, nu copiem și nu redăm automat audio sau video. Dacă sursa nu e confirmată, nu afișăm o piesă ghicită.

La artiști și creatori, propunerea este de booking: organizatorul plătește, onorariul e opțional, iar bugetul intern nu se transmite. La branduri, organizatorul poate propune o contribuție și poate deschide costurile și ipotezele pentru Zona de acord. Niciun tarif sau acord nu este confirmat automat.
