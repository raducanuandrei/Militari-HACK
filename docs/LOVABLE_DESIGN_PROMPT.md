# Prompt Lovable · redesign vizual Deal Room

**Cum îl folosim ca să nu ne încurcăm**
- Lovable lucrează într-un proiect separat („Deal Room · Design”), fără legătură cu repo-ul Militari-HACK.
- Lovable face doar aspectul, cu date demo scrise direct în cod. Logica (reguli, prețuri, AI) rămâne în `apps/web/src/engine` la noi.
- Când ne place ce iese, preluăm noi manual stilul și componentele în `apps/web`. Lovable nu atinge repo-ul.
- Prompt-ul vechi (`LOVABLE_PROMPT.md`, pagina pentru brand) rămâne valabil separat. Acesta e pentru aplicația internă.

Copiază tot ce e între liniile de mai jos în Lovable.

---

Construiește un **prototip vizual** (doar front-end, date demo scrise direct în cod) pentru **Deal Room**, o aplicație internă pentru echipa de parteneriate a unei case de discuri / agenții de talente. Utilizatorul primește un brief de la un brand (de exemplu o băutură care vrea o activare la un eveniment) și în câteva minute trebuie să răspundă cu ce poate vinde: ce moment, cu ce artist, la ce preț, cu ce drepturi de utilizare, verificat pentru exclusivitate și pentru regulile CNA. Ideea centrală: **„AI-ul extrage și scrie, regulile decid.”** Toată interfața e în **limba română**.

## Ce NU faci
- Fără backend, Supabase, autentificare, plăți, e-mail sau baze de date.
- Fără logică de business reală: rezultatele (stări, prețuri) sunt date fixe, exact cele de mai jos.
- Fără nume reale de artiști, branduri sau muzică. Afișează mereu eticheta „[DATE DEMO FICTIVE]”.
- Fără temă luminoasă și fără comutator light/dark. Aplicația e doar întunecată.

## Direcția vizuală
Stil **„dark neumorphism”** (inspirat de fișierul Figma Community „Dark Neumorphism UI Tesla app”), adaptat strict pe paleta noastră:
- **Panouri în relief:** umbre duble, cu lumină violet discretă sus-stânga și umbră neagră adâncă jos-dreapta.
- **Controale apăsate în suprafață:** câmpuri de text, segmented control, comutatoare, track-ul slider-ului.
- **Un singur accent luminos (glow):** violet. Îl folosim pe opțiunea selectată, pe thumb-ul slider-ului și pe arcul cadranului.
- **Colțuri mari:** 18–26 px. Spațiu generos, puține linii.
- **Element-semnătură: „biletul de deal”.** E un card ca un bilet de concert, cu o linie perforată și două decupaje semicirculare pe margini. Pe bilet: momentul ales, apoi un **cadran circular de buget** (ca cadranul de climă din template), care arată ce procent din buget consumă momentul, apoi prețul defalcat. Biletul e singurul loc unde suprafața violet e plină.

## Paleta (obligatorie, nu adăuga alte culori)
Definește-le ca variabile CSS cu exact aceste nume, ca să le putem prelua:
```
--bg #040308          fundal
--surface #25034E     biletul de deal (singura suprafață violet plină)
--violet #7303EF      buton secundar, opțiune selectată
--violet-bright #8C0DFC  glow, contur de focus, arcul cadranului (niciodată text pe fundal închis)
--acid #2FFE00        DOAR butonul principal și starea „Match confirmat”
--sky #78B3CF         DOAR în strălucirea de sus a paginii (hero)
--text #F4F1FF        text principal
--text-muted #B8B0D6  text secundar
derivate permise: --panel #0F0320, --panel-hi #160430, --inset #07020F
```
- Gradientul și sky apar **doar** în strălucirea de sus a paginii (radial, discretă). Fără bandă colorată în antet.
- **Un singur buton verde pe ecran**, cu text `#040308` pe el. Pe ecranul de comparare, când nu e niciun moment confirmat, nu apare deloc buton verde.
- Stările negative nu primesc culori noi: text secundar + iconiță + motiv scris.

## Reguli de accesibilitate și UX (nu se negociază)
- Text cu contrast minim 4.5:1. Zonele de click au minim 44×44 px.
- Starea nu se comunică doar prin culoare: mereu iconiță + text.
- Focus vizibil: contur de 3 px `--violet-bright`. Respectă `prefers-reduced-motion`. Animații de 200–400 ms.
- Font de sistem (`-apple-system, Segoe UI, Roboto`), iconițe **lucide-react**.
- Butoanele încep cu verb („Citește brief-ul”, „Creează propunerea”).
- Legi UX de urmărit: Goal-Gradient (pașii 1–2–3 mereu vizibili), Hick (puține opțiuni pe ecran), Fitts (butonul principal mare, lângă conținutul la care se referă, nu într-o bară fixă jos), Proximity (câmpurile grupate pe secțiuni), Serial Position (momentele confirmate primele), Peak-End (confirmare clară la final), Tesler (exemplul de brief e deja completat).

## Structura
Antet (nu sticky): logo „Deal Room” cu iconiță Handshake într-un cerc în relief; la mijloc pașii „1 Brief · 2 Momente · 3 Propunere” într-o pastilă apăsată, cu pasul curent în relief și cifra pe violet cu glow; în dreapta pastila „[DATE DEMO FICTIVE]”. Pașii neatinși încă sunt dezactivați.

### Ecranul 1 · Brief
- Titlu „Ce vrea brandul?”, subtitlu „Lipește brief-ul primit. Îl citim și completăm câmpurile; tu doar verifici.”
- **Starea inițială:** un singur panou cu textarea „Brief-ul brandului” (deja completat cu exemplul de mai jos) și butonul verde lat „Citește brief-ul” (iconiță Sparkles). Starea de încărcare: „Citesc brief-ul…”.
- **După citire:** două coloane. Stânga (sticky): textul brief-ului + buton secundar „Citește din nou”. Dreapta: câmpurile extrase în 3 grupe cu titlu mic, în majuscule:
  - **Brandul:** Nume, Categorie (select).
  - **Buget, perioadă, loc:** Buget maxim (€), Perioadă (două date), Oraș.
  - **Condiții:** Drepturi de utilizare (segmented: Organic / Paid 30 z / Paid 90 z / Perpetuu), comutator „Exclusivitate pe categorie”, comutator „Produs doar pentru 18+” (indiciu „De exemplu alcool”).
- Sub fiecare câmp, cu o linie violet în stânga, fraza din brief din care l-am extras (vezi datele). La final, butonul verde lat „Vezi momentele potrivite”.
- O variantă de stare: un mesaj discret cu iconiță Info, „AI-ul e offline, așa că am completat din exemplul salvat. Verifică câmpurile.”

### Ecranul 2 · Momente
- Titlu „Ce putem vinde pentru Nordic Spark”, subtitlu „Schimbă bugetul sau drepturile și vezi pe loc ce rămâne valabil. Regulile decid, nu AI-ul.”
- **Bara de scenariu** (un panou): slider „Buget” 1.000–12.000 € cu valoarea mare afișată, segmented-ul de drepturi și două comutatoare („Exclusivitate”, „Produs 18+”). Dacă scenariul diferă de brief, apare un rând jos: „Brief-ul cerea 5.000 €, paid ads 90 de zile, cu exclusivitate.” + buton „Revino la brief” (iconiță RotateCcw).
- **Stânga:** două liste grupate (rânduri cu separatoare fine, nu carduri separate):
  - **„Confirmate 2”:** fiecare rând se poate alege (radio). Rândul are titlul, „talent · eveniment · dată”, eticheta verde „Match confirmat” cu iconiță CheckCircle2 și prețul în dreapta. Rândul ales are fundal violet discret și o bară violet în stânga.
  - **„Nu trec acum 5”:** fiecare rând are iconița stării, titlul, meta, apoi „**Eticheta stării.** motivul”, prețul în gri și o săgeată. La click se desfășoară lista celor 7 verificări (trece / nu trece, cu iconiță).
- **Dreapta (sticky): biletul de deal.**
  - Antet: „MOMENT ALES”, titlul, talent · eveniment, oraș, dată · format.
  - Perforația.
  - Cadranul de buget (inel cu arc violet luminos, „84%” și „din buget” în centru), lângă el „TOTAL 4.215 €” și „din bugetul de 5.000 €”.
  - Liniile de preț: Tarif de bază, Drepturi (paid ads 90 de zile ×1,35), Exclusivitate pe categorie, Total.
  - „Match confirmat” și, dacă e cazul, nota CNA.
  - Butonul verde lat „Creează propunerea”.
- **Starea „Niciun pachet confirmat”** (de arătat pe o rută separată `/momente-gol` sau cu un comutator de demo): lista „Confirmate” e goală și scrie „Niciun moment nu trece toate verificările cu setările de acum.”. Biletul devine **bilet gol**, cu contur punctat. Pe el: „NICIUN PACHET CONFIRMAT”, titlul „Ce ar debloca un moment”, „Nu promitem ce nu putem livra. Alege o variantă:” și 3 rânduri, fiecare cu buton violet „Aplică”:
  - „Opening set + bar sampling”: +1.000 € la buget
  - „Opening set + bar sampling”: cu doar organic în loc de paid ads 90 de zile intră în buget
  - „TikTok „o zi la Nocturne” cu creator”: +715 € la buget

  Plus nota: „Backstage reel + live drop”: cere confirmarea scrisă pentru paid ads 90 de zile. Fără buton verde în starea asta.

### Ecranul 3 · Propunere
- Buton „← Momente”, titlu „Propunerea e gata de verificat”, subtitlu „Citește, schimbă ce vrei, apoi descarc-o. Nimic nu se trimite automat.”
- **Stânga, un document:** „[DATE DEMO FICTIVE]”, titlul „Nordic Spark × Ioana Pixel”, meta, apoi 5 secțiuni editabile direct în pagină (textul arată ca text normal, iar la focus apare câmpul apăsat): Rezumat, Exclusivitate, Drepturi de utilizare, Marcare și conformitate, Livrabile și dovezi.
- **Dreapta:**
  - Același bilet de deal, cu butonul verde „Descarcă propunerea” (FileDown). Sub el, două butoane secundare egale: „Salvează PDF”, „Exportă JSON”. După click apare: „Salvat pe calculator: propunere-nordic-spark.md. Nu s-a trimis nimic.”
  - Sub bilet, panoul „Teaser 9:16”: o previzualizare verticală 9:16 cu eticheta albă „Publicitate”, hook-ul „Am încercat să rezist până la 4 dimineața. Spoiler:” și „15 s · Nordic Spark”, explicația „Un clip scurt din piesă, cu marcajul „Publicitate”, atașat propunerii.” și butonul violet „Generează teaser”, cu starea „Se generează…”.
- Stil de print curat (fundal alb) pentru PDF.

### Pagina `/styleguide`
Toate componentele și stările pe o singură pagină: butoanele (principal, secundar, simplu, dezactivat), câmpuri, segmented, comutatoare, slider, rândurile de listă (ales, neales, respins închis și deschis), biletul plin și gol, cadranul la 30%, 84% și 100%, notele. Ne ajută să le preluăm în codul nostru.

## Date demo (scrise direct în cod, fără calcule)
**Brief-ul exemplu:**
> Salut! Suntem Nordic Spark, o băutură funcțională fără alcool, și vrem o activare în nightlife-ul din București între 20 și 22 martie 2027. Bugetul total e de maximum 5.000 €. Ne interesează momente cu artiști sau creatori care se potrivesc unui public urban, cu un ton energic, dar nu agresiv. Vrem exclusivitate pe categoria băuturilor funcționale la activarea respectivă. Avem nevoie obligatoriu de drepturi de republicare plătită (paid ads) pe conținut timp de 90 de zile.

**Câmpurile extrase:** Nordic Spark · Băuturi funcționale · 5.000 € · 20–22 martie 2027 · București · Paid 90 z · exclusivitate DA · 18+ NU.

**Momentele** (setările brief-ului: 5.000 €, paid 90 z, cu exclusivitate):

| Moment | Talent · eveniment · dată | Preț | Stare și motiv |
|---|---|---|---|
| TikTok „o zi la Nocturne” cu creator | Ioana Pixel · Nocturne Sessions · 21 martie 2027 | 4.215 € | Match confirmat. Notă CNA: „Ioana Pixel intră sub Decizia CNA 116/2026 și nu a depus încă notificarea. Verificați înainte de semnare.” |
| Opening set + bar sampling | Vlad Noir · Nocturne Sessions · 20 martie 2027 | 4.500 € | Match confirmat |
| Backstage reel + live drop | Duo Ecou · Urban Echo Showcase · 22 martie 2027 | 3.995 € | Neconfirmat: drepturi. Paid ads 90 de zile e încă în așteptarea confirmării scrise. |
| Main room visual drop | Mara Lune · Club Pulse · 21 martie 2027 | 4.180 € | Respins: exclusivitate. Categoria e deja ocupată de „Aqua Volta” la Club Pulse. |
| Moment de scenă cu headliner | Kosta Volt · Urban Echo Showcase · 22 martie 2027 | 9.980 € | Peste buget. Depășește bugetul cu 4.980 €. |
| Sunset reel pe malul mării | Ana Reel · Sunset Stage Costinești · 28 martie 2027 | 3.675 € | Altă dată sau alt oraș. E în Costinești, pe 28 martie. |
| DJ drop cu mențiunea brandului | Vlad Noir · Club Pulse · 20 martie 2027 | 2.950 € | Indisponibil. Toate sloturile sunt rezervate. |

**Prețul defalcat** pentru momentul ales (Ioana Pixel): tarif de bază, + drepturi ×1,35, + exclusivitate, total 4.215 €. Exact: tarif de bază 2.900 €, drepturi +1.015 €, exclusivitate +300 €, total 4.215 €. Cadranul arată 84%.

**Iconițe pe stări (lucide):** Match confirmat → CheckCircle2 · Indisponibil → Ban · Altă dată sau alt oraș → CalendarX2 · Blocat: public sub 18 ani → ShieldAlert · Respins: exclusivitate → Lock · Neconfirmat: drepturi → FileQuestion · Peste buget → Wallet.

## Responsive
- Sub 1000 px, totul trece pe o coloană: biletul apare sub listă, iar coloana cu brief-ul nu mai e sticky.
- Sub 640 px, pașii trec pe un rând separat sub logo.
