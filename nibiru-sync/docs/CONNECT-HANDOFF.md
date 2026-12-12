# Nibiru Sync — Connect și următorii pași

Data: 12 decembrie 2026. **Baza tuturor lucrărilor: ultima versiune de pe `main`.** La această comparație: `e801544`. Repo-ul nu are `master` drept ramură principală. Porniți fiecare sarcină de la `origin/main`, schimbați doar fișierele zonei voastre și integrați pe `main` după test și review. Nu forțați ramura și nu suprascrieți lucrările colegilor.

## Ce am comparat

Am inspectat fișierul atașat `NibiruConnect.html` ca text, fără să rulez codul. Este un build HTML, nu sursa editabilă, și diferă de `nibiru-sync/NibiruSync.html` din repo. **Arhivele ZIP cu sursa nu fuseseră încă primite la comparație.** Nu importați buildul în locul aplicației existente și nu presupuneți că backendul dintr-o arhivă lipsește până la inspecția ei.

| Zonă | În HTML Connect | Pe `main` și decizia de integrare |
|---|---|---|
| Inbox | „Connect Hub”, filtru conversații, detalii partener, fază, jurnal și stări de citire | Nu există ruta `/api/v1/connect`. Există oferte, răspuns în aplicație și remindere. Refolosiți ID-urile și contractele existente înainte de a introduce un inbox paralel. |
| Contact | Pornește o conversație din potrivire/ofertă; modal cu partenerul și contextul. | Raportul B2B are deja Contact, text editabil și cale de ofertare. Începeți din acel card; apoi legați conversația de oferta respectivă, fără să copiați calculele private. |
| Mesaje | Demo-ul folosește browser/local; modul conectat așteaptă `/api/v1/connect`, `/{id}/actions`, `/{id}/draft`, `/preview` și `/{id}/email`. | Aceste endpointuri nu există pe `main`. Gmail are deja autentificare și trimitere cu confirmare, fără citire inbox. Comparați ZIP-ul înainte să decideți ce reutilizați; nu montați SMTP sau trimitere automată ca scurtătură. |
| Asocieri | Această captură HTML are fluxul anterior cu date demo; nu conține un endpoint Gemini. | `/partners/discover` este un catalog documentat; `/partners/live` este Wikidata + Gemini separat. Cheia a răspuns la un test scurt, nu s-a verificat încă un raport live integral. Nu etichetați catalogul sau conversațiile simulate drept live. |
| Profil | Roluri ale demo-ului anterior și profil local/sesiune. Nu dovedește persistență pentru echipe. | Personalizarea B2B este de proiectat: profilul „cine ești” (brand, artist, creator) separat de partenerul căutat, cu valori opționale, editabile. Nu includeți date sensibile în brief-uri sau prompturi. |
| Media | Clipurile demo sunt incluse în HTML; nu dovedesc găsirea dinamică a imaginilor sau pieselor. | Codul B2B de pe `main` include imagini atribuite și câteva linkuri YouTube oficiale asociate identității exacte. Păstrați sursa, creditul și fallback-ul când lipsește un asset verificat. |

## Ordinea recomandată

1. **Agent integrare Connect:** când sosesc ZIP-urile, inventariază sursa React, API-urile, stocarea, licențele și ce e doar demo. Compară cu `nibiru-sync/apps/web/src/partners/`, `Portal.tsx`, `backend/offers.py`, `backend/watch.py` și `backend/gmail.py`. Nu rula scripturi din arhivă înainte de inspecție. Nu publica secrete, fișiere `.env`, inbox-uri sau date reale. Nu rescrie `NibiruSync.html`; este demo-ul offline anterior.
2. **Agent UI:** integrează Connect după opțiunea „Contactează” din raport: fișa partenerului, schița editabilă, starea, următoarea acțiune și Înapoi la același card. Pe telefon, navigație listă → conversație; pe desktop, panouri laterale. Onboardingul opțional e o sarcină separată: „Cine ești?” → „Ce oferi și cui?” → „Ce cauți acum?”. Afișează de ce a contat fiecare criteriu, fără a înlocui alegerile manuale.
3. **Agent research/backend:** pilot privat autentificat, cerere deliberată cu piață separată de orașul evenimentului; Wikidata pentru identități, Gemini pentru analiză, Commons pentru imagini cu drepturi verificate. Nu genera sigle sau linkuri de piese la ghici. La lipsă de rezultate ori 429, explică situația; nicio substituire tăcută cu date demo și niciun apel plătit automat la Skip.
4. **Agent QA:** verifică desktopul și telefonul, filtrarea, păstrarea numelui evenimentului, navigarea și Contact. Testează cu doi utilizatori sintetici că o conversație ori un token nu trec între conturi. Trimiterea se testează simulat și trebuie confirmată explicit pentru destinatarul și conținutul exact. Fără trimitere reală, acces la alt inbox sau activare Gemini publică în test.

### Starea lansării

Preview-ul public folosește catalogul și nu pornește Gemini sau Gmail. Pilotul privat folosește secrete din mediul Vercel Preview, nu din repo; testul de cheie a trecut, dar loginul și raportul complet trebuie validate. Codul OAuth și selectorul de piețe sunt candidați verificați cu furnizori simulați, nu funcționalități publicate pe `main` la momentul comparației. Următoarea decizie este integrarea sursei Connect după auditul ZIP-urilor; până atunci continuați din `main`, nu din buildul HTML.
