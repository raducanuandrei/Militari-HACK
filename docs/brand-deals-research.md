# Brand Deals — prompt pentru Gemini

Copiază blocul de mai jos în Gemini. Analizează doar surse pe care ai permisiunea să le partajezi.

```text
Ești cercetător de produs și analist tehnic pentru Militari-HACK, proiectul nostru pe pista Brand Partnerships la HACKSTAGE. Nu lucrăm la Jackpot. Vrem să intermediem parteneriate între branduri, organizatori de evenimente și creatori, în nișe de entertainment. Avem și un modul MP3/MP4 aproape terminat pentru content creation la artiști. Fă research și recomandă ce merită construit; nu implementa nimic.

REGULI: Citește repo-ul și istoricul doar dacă ai acces autorizat. Nu modifica fișiere, branch-uri sau setări; nu face commit, push ori deploy; nu trimite date, cod privat sau media către alte servicii. Dacă nu vezi codul, spune clar ce rămâne ipoteză. Verifică surse oficiale, citează linkurile lângă afirmații și separă funcții demonstrate, afirmații de marketing și ipoteze. Nu inventa bugete de piață, audiențe, drepturi sau disponibilitate. Verifică art. 5.2 din https://www.hackstage.ai/rules: nu presupune că modulul media poate fi reutilizat după pivot; separă codul scris în timpul hackathonului de codul anterior sau cu dată neclară.

1. PIAȚĂ. Compară 3 nișe din România: muzică independentă și nightlife, evenimente de sport/lifestyle, festivaluri culturale sau food. Pentru fiecare arată cine plătește, cine aduce oferta, ce se cumpără efectiv, cum începi fără lichiditate de marketplace și de ce ar merita atacată acum. Alege una și explică de ce le lași pe celelalte.
2. CONCURENȚĂ. Verifică SponsorMyEvent, SponsorKnot, SponsorUnited, MOCAPP, TikTok One, SISTERZ, plus alternative apropiate dacă găsești. Compară brief, matching, pachete, preț, disponibilitate, exclusivitate, drepturi asupra conținutului, pitch și măsurarea activării. Nu prezenta „AI matching”, QR sau combinarea participanților ca noutate dacă există deja. Dă două precedente locale confirmate din surse primare pentru activări creative, fără a le prezenta drept clienți.
3. CONCEPTE. Compară Sponsor Swarm (reconfigurare când un partener cade), Brand Fusion (două branduri neconcurente împart activarea), Sponsor Exchange (se vând momente, nu pachete Gold/Silver), Campaign Wind Tunnel (simulezi anulări și vezi ce poți salva), Unlock the Night (interesul publicului deblochează o activare) și Deal Relay (pilotul decide extinderea). Evaluează valoarea pentru buyer, diferențierea, demo-ul în 24h și dependențele. Alege un concept principal și cel mult un element spectaculos; spune și ce tăiem.
4. MP3/MP4. Dacă vezi repo-ul, urmărește upload → preview → alegerea segmentului → randare → export, cu fișiere și funcții. Separă implementat, mock și neconfirmat. Compară teaser de concept atașat propunerii, clip după aprobare și recap post-eveniment. Recomandă un singur loc în flux, cu cea mai mică legătură posibilă. Păstrează fluxul original pentru artiști intact. Dă un fallback dacă integrarea nu e gata sau reutilizarea codului nu e eligibilă. Nu folosi muzică, video sau logo-uri fără drepturi.
5. DEMO ȘI VALIDARE. Propune 3 ecrane: Brief → Compară pachete → Propunere editabilă. Arată o opțiune eligibilă, una respinsă pentru exclusivitate și una neconfirmată din cauza drepturilor de republicare; apoi scade bugetul live sub singura opțiune eligibilă și afișează „Niciun pachet confirmat”. AI-ul extrage criterii editabile și explică; regulile verifică bugetul, data, disponibilitatea și drepturile. Datele demo sunt fictive și marcate. Fără trimitere automată. Dacă modulul media e eligibil și pregătit, încheie cu primul teaser al campaniei; dacă nu, propunerea trebuie să rămână un demo complet și fără clip.

Livrează în română: verdict în 5 rânduri, matricea competitorilor cu surse, nișa și buyer-ul ales, MVP și ce excludem, scenariu de demo 60–90 secunde, împărțire pentru doi oameni și 3 întrebări de validat cu un mentor. Închide cu maximum 3 pași viitori; nu îi executa.
```

# Roluri pentru analiza Brand Deals

Folosește prompturile 1 și 2 în paralel, apoi transmite rapoartele agentului 3. Niciun agent nu implementează fără aprobare. Nu se modifică fluxul existent pentru artiști.

## 1. Audit tehnic MP3/MP4

Lucrează strict read-only. Nu edita fișiere și nu instala dependențe. Nu rula builduri sau servicii, nu schimba branch-ul, nu face commit, push ori deploy. Nu citi secrete. Urmărește upload MP3/MP4 → preview → alegerea segmentului → randare → export. Indică rutele, fișierele și funcțiile relevante. Separă implementat, mock și neconfirmat. Dacă repo-ul nu conține aplicația, raportează asta și nu inventa arhitectura.

Spune ce se refolosește fără refactor, unde s-ar lega „Generează teaser” dacă există deja o propunere, ce câmpuri primește acum modulul și ce nu poate face încă. Compară cu o demonstrație separată a exportului existent, fără integrare de cod. Identifică riscurile pentru upload, randare și export. Notează ce arată istoricul despre data implementării; nu presupune că reutilizarea e eligibilă după pivot. Încheie cu maximum trei pași viitori și nu îi executa.

## 2. Analiză de produs

Strict read-only. Pentru traseul brief → pachet eveniment/creator/activare → propunere, compară teaser de concept (draft atașat propunerii), clip după aprobarea brandului și recap după eveniment. Pentru fiecare arată cine decide, de ce ar folosi clipul, intrările, ce se poate refolosi realist și ce muncă nouă apare. Alege un singur loc pentru MVP și unul pentru mai târziu. Scrie demo-ul în 45–60 secunde. Nu inventa capabilități, rezultate sau drepturi asupra materialelor. Nu trimite nimic automat.

## 3. Decizie de integrare

Strict read-only. Verifică rapoartele 1 și 2. Dacă se contrazic, verifică în cod sau marchează necunoscuta. Livrează: PĂSTRĂM (fluxul original), REFOLOSIM (o capabilitate demonstrată), ADĂUGĂM MAI TÂRZIU (punctul de integrare și câmpurile), PLAN B (fără modul sau fără integrare) și VERIFICĂM ÎNAINTE DE COD (maximum trei criterii, inclusiv că fluxul pentru artiști funcționează independent). Alege integrare acum / demo separat / amânare, motivat prin valoare, timp și risc. Nu începe lucrul.
