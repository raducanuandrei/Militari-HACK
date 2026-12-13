# SYNQ · invitații private prin email

## Ce există acum

Invitația este o notificare scurtă: ai o propunere în SYNQ, consult-o după autentificare.
Suma, termenii, mesajele și răspunsul rămân în SYNQ. Linkul intră în aplicație; nu este
un link public pentru ofertă. Acceptarea invitației nu înseamnă acceptarea ofertei.

Serviciul poate fi testat local cu un transport fals și o bază de date de test.
Routerul pilot este montat, cu livrarea oprită implicit. Niciun furnizor de email, cont
personal sau adresă @SYNQ nu este conectat prin acest cod. Flagul de identitate
nu pornește trimiterea.

## Verificarea destinatarului în staging

1. Separă deploymentul, Auth0 callback-ul, baza de date și secretele de producție.
2. În staging, configurează `SYNQ_INVITE_VERIFIED_IDENTITY=1` și
   `SYNQ_INVITE_IDENTITY_SECRET` cu un secret dedicat, aleator, de cel puțin
   32 de octeți, diferit de `SESSION_SECRET`. În producție lasă flagul neconfigurat
   sau `0` până la verificarea fluxului. Nu pune secrete în repo, în chat sau în client.
3. Autentificarea în staging cere și [scope-ul OIDC de email](https://auth0.com/docs/get-started/apis/scopes/openid-connect-scopes).
   Codul acceptă numai `email_verified: true` de la Auth0, niciodată o adresă tastată
   în profil, date din request sau un indicator trimis de client.
   Sesiunea semnată conține doar un HMAC, nu adresa în clar. Digestul nu apare
   în `/api/v1/session`. Cheia separată trebuie să rămână stabilă cât timp sunt
   valabile invitațiile; rotația ei invalidează invitațiile nepreluate.
4. Rulează cu transportul fals: destinatar corect și verificat, alt cont, adresă
   neverificată, link expirat, link redirecționat, reluare din alt browser. Nu folosi
   adrese reale în fixture. Pentru invitațiile reale e necesar și traseul UI
   autentificare → revenire în invitație → confirmare → negociere; acesta nu este
   conectat de routerul de fundație.

## Expeditor temporar vs. lansare

- **Test privat:** contul de email de test aprobat, conectat numai în staging,
  sau un inbox capturator. Separă acreditările de producție. Restricționează
  trimiterea la destinatari de test aprobați explicit; fără mesaje automate.
- **Lansare:** o adresă tranzacțională unică @SYNQ pe un domeniu verificat de
  furnizor, cu SPF/DKIM și un DMARC compatibil. Servește linkuri doar pe originea
  SYNQ configurată în backend. Nu folosi contul personal ca fallback public și
  nu activa transportul legacy Gmail/SMTP ca substitut automat.
- **Înainte de activare:** transport server-side configurat cu secrete, domeniu
  verificat, HTTPS, verificare pentru accesul la dosarul standard, retenție și
  limitare la volum configurate, confirmare explicită per mesaj. Testul real
  necesită aprobarea destinatarului și a textului; testele automate nu trimit mail.

## Pilot din catalog, fără Gmail

Căutarea nu deschide un client de mail. Când pilotul este configurat, editorul
arată destinatarul (doar pentru citire), propunerea privată și butonul
**Trimite invitația**. Serverul rezolvă destinatarul din catalog și confirmă că
nu s-a schimbat după previzualizare. Expeditorul folosește un singur domeniu
verificat; notificarea trimisă are doar text standard și linkul SYNQ. Nu trimite
propunerea, atașamente, bugete sau adrese către AI. O invitație pe destinatar și
expeditor la 72 h; limita persistă în baza de date. Nu există trimitere automată
la căutare, contact în masă sau reîncercare la rezultat necunoscut.

Config exclusiv server, inițial oprit:
- `SYNQ_INVITE_MAIL_MODE=resend-pilot`, `SYNQ_INVITE_RESEND_KEY` (cheie cu
  permisiune doar de trimitere), `SYNQ_INVITE_FROM` (adresă pe domeniul verificat
  în Resend) și `SYNQ_INVITE_ORIGIN` (originea HTTPS exactă a deploymentului).
- Variabilele de identitate de mai sus, plus `SYNQ_INVITE_OPERATOR_SUBJECT` și
  `SYNQ_INVITE_APPROVED_RECIPIENTS` (obiect JSON server-side: ID de catalog →
  adresă profesională aprobată; nu popula din rezultate Gemini).
- Folosește o bază persistentă separată pentru staging. Înainte de activare,
  aprobă textul și inboxul propriu de test și dezactivează trackingul de click.
  Verifică semnarea domeniului și păstrarea fragmentului după autentificare.
- Propunerea poate fi citită numai în SYNQ cu adresa verificată care a primit
  invitația. Deschiderea nu acceptă oferta și nu creează automat un chat. Chatul
  pentru partenerii On SYNQ rămâne fluxul existent.
