# Campanii și clasamente

Intrarea activă este **Connect → Campanii și clasamente** (`#connect`). Modulul folosește tiparul de sumar, filtre, listă și detaliu din `hub/Campaigns.tsx` și `hub/Rank.tsx`, plus `Badge` din `hub/Common.tsx`. Nu citește inboxul, scenariile comerciale sau clasamentele din demo-ul vechi.

## Raport privat, doar citire

În sesiunea autentificată, adaugă mai întâi linkurile de administrare pentru cel mult 10 oferte distincte din aceeași campanie. Un partener per ofertă, o ofertă per partener. Pentru fiecare trebuie să existe un contract neînchis asociat versiunii curente a ofertei, după confirmarea interesului. Organizația curentă se validează prin `NIBIRU_CONTRACT_ORGANIZATIONS`. Apartenența la organizație nu acordă acces la finanțele altui proprietar.

- `POST /api/v1/contracts/insights/snapshot` cere sesiunea proprietarului și linkul privat pentru fiecare ofertă. Toate datele se citesc în aceeași tranzacție SQLite. Un singur acces invalid oprește raportul. Nu trimitem tokenuri în URL sau în CSV.
- Proprietarul introduce ID-ul campaniei, ID-urile partenerilor și formatul comun. Confirmă manual doar elementele pe care le-a verificat, cu data livrării. Un livrabil poate fi selectat numai în starea `in_review`, cu o singură dovadă care acoperă întreaga cantitate. ID-ul derivă din contract, descriere și unitate, nu din ordinea în listă. Redenumirea schimbă identitatea. Liniile ambigue și referințele unice refolosite sunt excluse. Nu adunăm cantități, nu detectăm automat suprapunerea conținutului, nu emitem avize juridice.
- La confirmare recitim datele și respingem versiunile sau accesul schimbate. Asocierea, aprobările și datele de livrare sunt declarații pentru acest raport, nu înscrieri în contract sau aprobări de organizație. Nu există import JSON prezentat drept date autentificate.
- Doar plățile în EUR înregistrate manual de proprietar pe versiunea curentă, cu organizatorul plătitor. Fără venituri, propuneri, estimări, angajamente, verificare bancară ori conversii. CSV-ul include identificatorii de trasabilitate, nu descrierea privată a tranzacției. Fișierul exportat conține informații confidențiale.
- Raportul nu este un registru permanent sau o clasificare a întregii organizații. Ștergerea selecției sau ieșirea din Connect eliberează raportul din memorie. `ModuleReaders` rămâne un adaptor separat pentru viitoare module autorizate; nu este alimentat din datele demo sau dintr-un fișier local.

## Reproducerea unui rând în preview

Din `nibiru-sync/apps/web`, rulează `npm ci`, setează `VITE_NIBIRU_STATIC_PREVIEW=1` și pornește `npm run dev`. Deschide `#connect`, apoi **Campanii și clasamente → Încarcă exemplul**. Exemplul se încarcă doar în preview sau în sesiunea demo. Datele fictive sunt marcate și în CSV.

1. În **Live Sessions**, pentru iunie 2026, alege **Livrabile dovedite → Video**. Deschide Studio A. D1 v2 și D2 v1 dau 2 livrabile. D1 v1 a fost înlocuit. P1 de 45.000 eurocenți dă 450 EUR. Estimarea P2 nu intră. Studio B are 1 livrabil. Studio C nu are dovezi și nu primește loc.
2. Deschide **Perioadă** și schimbă prima zi în 22 iunie. Rămâne D2 pentru Studio A. Nu apare nicio plată documentată în acest interval. CSV-ul păstrează cele trei rânduri afișate în aceeași ordine, cu locul necompletat pentru rândurile fără indicator. Sumele CSV sunt în EUR cu punct zecimal.
3. Revino la toată perioada. La **Conversii atribuite**, codul indică Studio A, iar UTM indică Studio B. Comenzile nu sunt tratate ca vânzări incrementale. La egalitate locurile se împart.
4. **Summer Tour** afișează starea fără măsurători. Butonul de ștergere eliberează selecția din memorie.

Comutatorul comun RO/EN păstrează selecția și raportul curent.

Rulează `npm test`, `npm run build` și `npm run lint` pentru verificare.
