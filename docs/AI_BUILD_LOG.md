# Cum am construit SYNQ cu AI

Selecție de fragmente din zilele de lucru la hackathon. Nu este exportul integral al conversației. Am păstrat doar mesajele despre proiect, fără credențiale sau discuții personale.

## Fragmente originale

### 1. Un festival era exemplul, nu limita produsului

> **Andrei:** sper ca n ai lasat doar artist, era doar un exemplu sa intelegi

> **Asistent:** Nu, n-am limitat căutarea la artiști. În SYNQ poți căuta și branduri, creatori de conținut sau festivaluri.

**Ce am construit:** selecția rolului și a obiectivului înainte de căutare, cu trasee diferite în funcție de partenerul căutat.

### 2. Negocierea nu trebuia să înceapă mereu de la zero

> **Andrei:** când cauți la rezultate as vrea să ti arate conturile de demo, as vrea sa ti arate un cont de demo de parca ai vb cu el deja, as vrea sa poti sa negociezi mai multe detalii- gândește te la toate detaliile posibile.

> **Asistent:** Da, demo-ul ar trebui să arate și cum continui o negociere deja începută, nu doar cum trimiți prima ofertă.

**Ce am construit:** Mira Stelar apare în rezultate și are deja o conversație și o contraofertă. Poți negocia suma, avansul, livrabilele, termenul, drepturile și exclusivitatea.

### 3. Oferta și ciorna trebuiau să rămână în mesaje

> **Andrei:** a si daca ai intrat in trimite mesaj- si cu conturile demo, si le trimiti propunerea de contract etc, ar trebui sa ramana acolo in mesaje

> **Asistent:** Da. Dacă trimiți mesajul sau propunerea în demo, conversația trebuie să rămână în Connect, ca s-o poți relua și după ce ieși din ea.

**Ce am verificat:** oferta acceptată trece în ciornă fără reintroducerea termenilor. Mesajele, ofertele și ciorna se redeschid din Connect după refresh în aceeași filă.

### 4. Juriul trebuia să poată intra direct

> **Andrei:** trebuie sa facem fara cont btw- asa ca scoatem autentificarea, lasam onboardingul si numele ca sa poata sa intre - scoatem auth0 ul

> **Asistent:** Da. Pentru demo, intri cu numele și onboardingul, fără ecranul Auth0. Conversațiile reale și datele private rămân protejate.

**Ce am construit:** două căi separate. Demo-ul pornește fără cont, iar zona cu date reale păstrează autentificarea.

### 5. QYS trebuia să răspundă cu AI, nu doar să aibă un buton

> **Andrei:** nu, fa si ai ul sa functioneze si nu l denumi, spune ca e ai ul qys

> **Asistent:** În interfață îl numim **QYS**. Îl leg separat de catalog, ca să fie clar când ai un rezultat AI live, și păstrez limita comună de 1 $.

**Ce am verificat:** o analiză QYS din producție a returnat cinci artiști cu surse. QYS interpretează precedentele din catalog, iar rezultatele nu confirmă tarife sau disponibilitate.

## Briefuri reformulate pentru claritate

Acestea rescriu cerințele din conversații într-o formă mai ușor de implementat și verificat. Nu sunt citate sau transcrieri.

### 1. Potriviri pentru toate tipurile de parteneri

Construiește căutarea în jurul a trei alegeri: cine sunt, pe cine caut și ce vreau să obțin. Adaptează filtrele și recomandările pentru branduri, artiști, creatori și festivaluri. Un brand care caută alt brand trebuie să primească alte criterii decât un festival care își formează lineupul.

### 2. O negociere pe care juriul o poate continua

Afișează profilurile fictive în rezultatele obișnuite, marcate clar „On SYNQ · Demo”. Pentru Mira Stelar, pornește cu o conversație și o contraofertă. Lasă vizitatorul să negocieze prețul, avansul, livrabilele, termenul, drepturile și exclusivitatea. Ciorna trebuie să preia exact versiunea acceptată, iar conversația să poată fi redeschisă din Connect după refresh.

### 3. Acces fără cont, fără a deschide datele private

Lasă juriul să intre în demo cu un nume afișat și un onboarding scurt. Păstrează autentificarea pentru conturi, mesaje și dosare reale. În demo nu se trimit e-mailuri, nu se semnează contracte și nu se fac plăți.

### 4. QYS: de ce se potrivește, nu doar cine apare primul

Pentru fiecare candidat, arată un precedent cu sursă, explică de ce contează pentru obiectivul ales și spune concret ce mai trebuie confirmat. Nu inventa tarife, disponibilitate, audiență sau ROI. Arată clar diferența dintre analiza QYS și simpla căutare în catalog. Dacă analiza nu e disponibilă, lasă catalogul accesibil.
