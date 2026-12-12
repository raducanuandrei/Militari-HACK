# Contracte în Connect

În aplicația autentificată, deschide detaliile private ale versiunii cu
**Interes confirmat** și apasă **Solicită contractul**. Se înregistrează un
dosar intern cu starea **Solicitat** și oferta de referință, apoi organizația
poate completa și revizui evidența. Tipul acordului rămâne propus, iar
verificarea juridică rămâne în așteptare. Modulul lucrează cu referințe text
pentru documente și dovezi.

Configurează pe server `NIBIRU_CONTRACT_ORGANIZATIONS` ca obiect JSON care
asociază fiecare subiect autentificat din Auth0 cu un singur ID stabil de
organizație, de exemplu `{"auth0|utilizator-demo":"festival-demo"}`.
Atribuirea și retragerea apartenenței se fac pe server. Rutele cer această
asociere și `AUTH_DISABLED=false`. Proprietarul ofertei are nevoie de linkul
privat al versiunii pentru a deschide dosarul. Membrii aceleiași organizații
pot citi și actualiza dosarul. Stocarea folosește volumul privat persistent
al ofertelor, configurat prin `NIBIRU_OFFERS_DB`.

Prefixul API este `/api/v1/contracts`.

| Metodă și cale | Operație |
|---|---|
| `POST /requests` | Primește `ownerToken`; deduce oportunitatea și versiunea din stocare, apoi salvează condițiile sursă. Retrimiterea aceleiași cereri redeschide dosarul. |
| `GET /opportunities/{opportunityId}` | Deschide versiunea curentă a dosarului din organizația utilizatorului. |
| `GET /{contractId}/versions/{version}` | Deschide o versiune salvată. |
| `POST /{contractId}/versions` | Primește `baseVersion` și `data`. Păstrează versiunile precedente și respinge o actualizare concurentă de la o versiune depășită. |

Cantitatea dovedită însumează cantitățile consemnate manual pe referințe
distincte ale aceleiași obligații. Restul pozitiv este **neverificat**.
Referințele se înregistrează pentru segmente distincte.

Din `nibiru-sync/`, verifică fluxul cu
`python -m unittest backend.contracts.test_contracts`.
