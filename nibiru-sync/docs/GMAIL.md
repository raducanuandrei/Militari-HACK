# Gmail: invitații cu aprobare explicită

Aplicația pregătește un e-mail din Contact sau după crearea linkului pentru partener. Numai varianta din ofertă include automat linkul de răspuns. Formularul are un singur destinatar, fără CC/BCC, atașamente, trimitere în masă, mesaje programate sau urmărirea căsuței. Fără configurare, previzualizarea, copierea și deschiderea mesajului în aplicația de e-mail funcționează; doar utilizatorul îl trimite de acolo. Răspunsurile prin linkul ofertei rămân separate.

## Din Descoperă în Connect

Pe card apasă **Contactează** sau în raport **Deschide în Connect**. Se păstrează în memorie partenerul și invitația editată, fără date de contact în URL. Opțiunea **E-mail** păstrează linkurile profesionale și nu presupune o adresă. În preview public poți copia invitația, dar nu poți conecta Gmail sau trimite. Într-o sesiune privată cu Gmail conectat, introdu o singură adresă, verifică previzualizarea, confirmă destinatarul și conținutul, apoi apasă **Trimite prin Gmail**. Alegerea canalului, căutarea și previzualizarea nu trimit mesaje.

## Activare intenționată pe un mediu privat

**Nu activa pe o funcție Vercel stateless.** Pornirea OAuth, callback-ul, starea contului, previzualizarea și trimiterea necesită același proces. SQLite păstrează registrul anti-duplicare, nu conexiunile sau mesajele.

1. Configurează mai întâi autentificarea Auth0 și o origine publică **HTTPS** pentru același frontend și backend. Gmail nu se activează în modul demo, chiar dacă restul variabilelor există.
2. În Google Cloud activează Gmail API și configurează consimțământul pentru un client OAuth **Web application**, cu cont de test explicit autorizat. Adaugă exact URL-ul `https://<gazdă>/api/v1/partners/gmail/callback` în **Authorized redirect URIs**. Înregistrează numai `openid`, `email` și `https://www.googleapis.com/auth/gmail.send`; pentru aplicația externă în producție, verifică cerințele Google aplicabile pentru permisiunea sensibilă `gmail.send`. Nu cere permisiuni de citire.
3. Setează pe server, în secret manager (nu în frontend/Git): `NIBIRU_ENABLE_GMAIL=1`, `NIBIRU_GMAIL_ORIGIN=https://<gazdă>` exact, fără slash final, `NIBIRU_GMAIL_CLIENT_ID`, `NIBIRU_GMAIL_CLIENT_SECRET`, `NIBIRU_GMAIL_DB` (cale absolută către un fișier SQLite într-un director privat, volum **persistent**), `NIBIRU_GMAIL_LEDGER_KEY` (secret aleator stabil de cel puțin 32 de caractere, distinct de cheile Auth0 și Google). Nu folosi un volum temporar sau mai multe instanțe cu registre diferite.
4. Folosește **un singur proces** FastAPI. Înainte de activare exclude query-string-ul callback-ului OAuth din logurile reverse proxy, server, CDN și observabilitate. De exemplu, pornește Uvicorn cu `--no-access-log` dacă serverul nu oferă filtrare pe rută. Nu colecta corpul cererilor în loguri, replay sau analytics. Servește rutele Gmail și răspunsurile de autentificare fără cache.
5. Conectarea temporară poate fi întreruptă din aplicație; aceasta uită conexiunea curentă local. Pentru revocarea grantului Google, utilizatorul îl elimină și din setările Google Account. Expirarea accesului, deconectarea sau repornirea procesului cer o nouă conectare.

## Limite și comportament

- Tokenul Google de acces rămâne numai în memoria serverului, asociat identității Auth0 și sesiunii care a dat consimțământul. Nu solicităm sau stocăm tokenuri de reîmprospătare.
- La trimitere, serverul verifică originea, sesiunea și o confirmare separată pentru destinatarul, subiectul și mesajul previzualizate. Un alt cont nu poate reutiliza confirmarea. Un utilizator trimite maximum 12 mesaje sau încercări Gmail în 24 de ore prin aplicație.
- Registrul persistent reține numai amprente autentificate ale mesajelor/identităților, stările, momentul ultimei încercări și identificatorul Gmail dacă a fost confirmat. Mesajul și adresa nu sunt stocate în registru.
- Același mesaj nu este retrimis dacă Gmail l-a acceptat sau a răspuns ambiguu. Pentru un rezultat nedeterminat, verifică manual Gmail → Mesaje trimise; nici aplicația, nici un job de fundal nu reîncearcă. Cheia registrului și volumul sunt necesare pentru ca această protecție să funcționeze după restart.
- Conectarea folosește un token de scurtă durată și nu sincronizează răspunsuri din Gmail. Recepția automată de e-mail ar necesita un proiect separat, permisiuni suplimentare, consimțământ și verificări. Destinatarul poate folosi deja linkul ofertei pentru a răspunde în SYNQ.
- Nu afișa această funcție drept „livrat în inbox”: trimiterea confirmată înseamnă că API-ul Gmail a acceptat mesajul, nu că destinatarul l-a deschis sau că livrarea este garantată.

Surse: [OAuth pentru servere web](https://developers.google.com/identity/protocols/oauth2/web-server), [permisiuni Gmail](https://developers.google.com/workspace/gmail/api/auth/scopes), [trimiterea mesajelor Gmail](https://developers.google.com/workspace/gmail/api/guides/sending).
