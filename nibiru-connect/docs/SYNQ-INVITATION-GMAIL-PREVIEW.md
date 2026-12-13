# SYNQ: expeditor Gmail temporar pentru test privat

**Stare:** adaptor disponibil în cod, nemontat. Niciun cont, token sau e-mail real
nu a fost folosit. Producția rămâne independentă: adresa tranzacțională @SYNQ nu
folosește contul temporar ca rezervă.

## Ce verifică adaptorul

- Acceptă numai un deployment Vercel Preview, pe originea HTTPS exactă configurată,
  distinctă de originea Production. Când oricare verificare lipsește, ruta rămâne
  închisă. Preview trebuie să fie și protejat la nivel Vercel; variabilele de
  mediu nu sunt ele însele un control de acces la site.
- Un singur subiect Auth0 aprobat poate crea ciorna și confirma trimiterea, către
  o singură adresă de test. Contul destinatar își poate deschide invitația numai
  după autentificare și potrivirea e-mailului verificat din Auth0. Fără publicarea
  automată a profilului, acces la altă conversație sau acceptarea ofertei.
- După revizuire și confirmare, mesajul MIME are destinatarii și textul fixe,
  fără ofertă, buget, termenii contractului sau text arbitrar introdus de client.
  Linkul unic duce în SYNQ. Cu Gmail API, „sent” înseamnă că API-ul a acceptat
  cererea, nu că persoana a primit sau a citit mesajul. După timeout, rezultatul
  este necunoscut și nu se retransmite automat.

## Condiții pentru montare în test

1. Pregătește un Preview **protejat** cu baza de date, Auth0 callback-ul, aplicația
   OAuth și secretele separate de Production. Expune
   [variabilele de sistem Vercel](https://vercel.com/docs/environment-variables/system-environment-variables).
   Activează verificarea e-mailului destinatarului numai în acest mediu, conform
   [SYNQ-INVITATION-DELIVERY.md](./SYNQ-INVITATION-DELIVERY.md). Lasă vechiul
   `NIBIRU_ENABLE_GMAIL` oprit.
2. Setează doar în acel Preview:

   | Cheie | Valoare |
   | --- | --- |
   | `SYNQ_INVITE_MAIL_MODE` | `staging-gmail` |
   | `SYNQ_INVITE_GMAIL_PREVIEW_ORIGIN` | `https://` plus hostname-ul exact din `VERCEL_BRANCH_URL`, fără slash final |
   | `SYNQ_INVITE_GMAIL_OPERATOR_SUBJECT` | Subiectul Auth0 verificat al operatorului de test |
   | `SYNQ_INVITE_GMAIL_FROM` | Adresa exactă a inboxului Gmail care a consimțit |
   | `SYNQ_INVITE_GMAIL_FROM_SUBJECT` | Subiectul Google verificat al aceluiași cont |
   | `SYNQ_INVITE_GMAIL_TEST_RECIPIENT` | O adresă de test aprobată, accesibilă separat de contul operatorului în Auth0 |

3. Configurează în proiectul Google de test Gmail API cu un client separat și
   utilizatorul de test aprobat. Cere numai
   [permisiunea de trimitere Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes)
   și scope-urile de identitate necesare `openid`/`email`; fără citirea inboxului,
   modificare de mesaje sau token de reîmprospătare. Următoarea integrare trebuie
   să obțină acordul prin OAuth și să verifice pe server identitatea, subiectul,
   e-mailul, scope-urile și expirarea. Folosește o sursă verificată pentru un
   grant scurt, partajată în siguranță între instanțele de test (sau staging
   controlat cu o singură instanță); nu reutiliza dicționarele din RAM din
   implementarea Gmail veche pe mai multe instanțe Vercel. Nu pune chei sau
   tokenuri în repo, în chat, în loguri, în localStorage sau în profil.
4. În bootstrap-ul explicit de **staging**, injectează acel cititor de grant
   (`load_grant` trebuie să fie sincron și să nu reîmprospăteze grantul) și un
   transport HTTP sincron, cu timeout, fără redirecturi și fără retry, în
   `backend.staging_invite_gmail.build_staging_router`. Montează doar acel
   router la ruta privată, nu și routerul implicit cu același prefix. Transportul
   trimite exclusiv un [mesaj Gmail API `users.messages.send`](https://developers.google.com/workspace/gmail/api/guides/sending).
   Acest commit **nu face** integrarea OAuth, montarea sau conectarea interfeței
   de revenire din link.
5. Testează mai întâi cu un client HTTP capturator, apoi rulează traseul complet
   de test cu două conturi: ciornă → confirmarea destinatarului și a textului →
   e-mail → autentificarea destinatarului → afișarea ofertei. Trimite un test real
   numai după aprobarea explicită a expeditorului, destinatarului și textului.

Din `nibiru-connect`, fără rețea sau acreditări:

```sh
python -m unittest backend.test_staging_invite_gmail backend.test_private_invites backend.test_main
```
