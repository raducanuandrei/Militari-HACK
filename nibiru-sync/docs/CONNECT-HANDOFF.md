# Nibiru Sync — integrarea Connect

**Baza de lucru: `origin/main`.** La comparație: `ccfbe57`. Sursa lui Radu este pe [`feature/connect-hub-isolated`, commitul `24d7af1`](https://github.com/raducanuandrei/Militari-HACK/tree/24d7af1ef0958dca0c11225faa4a0f4b898db93e/nibiru-connect), în directorul separat `nibiru-connect/`. HTML-ul din acel commit este identic cu fișierul atașat `NibiruConnect.html`. Nu e necesar ZIP-ul pentru acces la sursa React și Python. Inspecția a fost statică; rutele și testele există, dar nu sunt dovezi de producție.

## Ce luăm și ce păstrăm

| Zonă | Ce aduce Connect | Decizia pentru Nibiru Sync |
|---|---|---|
| Navigație | Hub separat pentru conversații și negociere | Bară jos cu iconițe Nibiru: **Descoperă · Connect · Profil**. Păstrăm designul violet, cardurile, filtrele și navigația curentă. Pe telefon: listă → conversație → detalii; pe desktop: listă și conversație alăturate. |
| Inbox | Filtru după etapă, necitite, cronologie, detalii partener | Connect devine destinația pentru conversațiile reale. „Contactează” din raport poate deschide firul corect fără a reseta căutarea. Baza este ID-ul intern stabil, nu numele partenerului. Fără inbox fictiv sau badge-uri inventate pe linkul public. |
| Negociere | Schiță editabilă, versiuni de propunere, solicitare de modificare, contraofertă, acceptare/refuz, întâlnire cu ICS și jurnal | Prima etapă: fir și stări, propunere revizuită și răspuns explicit. Păstrăm calculul și contractul de ofertă al aplicației noastre. Programarea/atașamentele pot urma. În demo-ul lui Radu există răspunsuri și acceptări simulate; acestea nu intră în fluxul real. |
| Backend | FastAPI `/api/v1/connect` (listare și creare), `/{id}/actions`, `/{id}/draft`, `/{id}/email`; Auth0, director de identități aprobat, SQLite și motor TS compilat | Folosim sursa drept referință, nu montăm routerul ca atare. Verificarea pentru fiecare participant pornește din autentificarea noastră și dintr-un ID verificat. Stocarea trebuie să fie persistentă; nu SQLite efemer pe Preview. |
| Date și mesaje | Proiecție pentru partener, context trimis la LLM și trimitere/atașament SMTP | În codul sursă, proiecția pentru partener nu elimină toate câmpurile de brief și ofertare, iar ciorna AI folosește contextul conversației. Definiți un DTO explicit cu câmpuri pe care utilizatorul le-a aprobat. Păstrăm Gmail-ul nostru cu confirmare și protecție la retrimitere; nu activăm SMTP paralel și nu atașăm JSON intern. |
| Căutare | Catalogul din aplicația Connect este separat și are date demonstrative; nu rezolvă Gemini Search | Catalogul documentat al Nibiru rămâne separat de interogarea live. Pilotul privat folosește Wikidata pentru entități și Gemini pentru idei. Raportul Google Search cu surse e o cale separată. Nu înlocuiți rezultatele live eșuate cu demo. |

## Ordinea muncii

1. **UI:** montați navigația fără schimbare de temă ori router nou. Păstrați starea căutării, cardul activ și accesul prin linkurile private existente. Connect poate porni cu stare goală clară. Profilul „cine ești” (brand, artist, creator) e diferit de „pe cine cauți”.
2. **API Connect:** definiți firul, participanții și jurnalul versionat; legați firul de oferta curentă. Refolosiți ce este sigur din modelul de stări, nu identitățile și datele demo. Testați proiecții separate pentru proprietar și destinatar. Nu transferați bugetul intern, nota de negociere, identificatori de sesiune ori contextul brut al conversației.
3. **Gemini:** păstrați cheia doar în Vercel Preview. A răspuns la un test de generare scurt, dar loginul și raportul complet nu au fost validate împreună. Configurați **Sign in with Vercel**, callback-ul exact al Preview-ului, apoi autorizați explicit contul pentru căutare. Selecția pieței este separată de orașul evenimentului. Afișați imagini și piese doar pe potrivire de identitate și sursă verificabilă.
4. **QA:** două conturi sintetice, niciun acces între fire neautorizate, niciun buget intern vizibil, nicio trimitere automată. Verificați desktop și mobil, trecerea dintre taburi, redeschiderea ofertei, erorile 401/429 și rezultatul gol. Pentru Gemini confirmați țara, sursa, creditul imaginii și că o acțiune clară declanșează o cerere, fără retry automat sau date demo.

Nu suprascrieți HTML-ul lui Radu, nu publicați credentiale/inbox-uri și nu înlocuiți aplicația `nibiru-sync` cu directorul `nibiru-connect`. Integrați pe `main` doar modificări revizuite și testate. Linkul public rămâne catalog, nu pilotul cu chei.
