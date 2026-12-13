# Cum am construit SYNQ cu AI

Selecție de fragmente din zilele de lucru la hackathon. Formulările lui Andrei au fost editate pentru claritate, fără a schimba cerințele. Nu este exportul integral și nu include credențiale sau discuții personale.

## Fragmente de conversație editate pentru claritate

### 1. Un festival era exemplul, nu limita produsului

> **Andrei:** Artiștii erau doar un exemplu. Vreau ca aplicația să funcționeze la fel de bine pentru branduri, creatori și festivaluri.

> **Asistent:** Nu, n-am limitat căutarea la artiști. În SYNQ poți căuta și branduri, creatori de conținut sau festivaluri.

**Ce am construit:** selecția rolului și a obiectivului înainte de căutare, cu trasee diferite în funcție de partenerul căutat.

### 2. Negocierea nu trebuia să înceapă mereu de la zero

> **Andrei:** Vreau ca profilurile demo să apară direct în rezultate. Pe unul dintre ele, conversația să fie deja începută, ca juriul să poată continua negocierea și să schimbe mai mult decât prețul.

> **Asistent:** Da, demo-ul ar trebui să arate și cum continui o negociere deja începută, nu doar cum trimiți prima ofertă.

**Ce am construit:** Mira Stelar apare în rezultate și are deja o conversație și o contraofertă. Poți negocia suma, avansul, livrabilele, termenul, drepturile și exclusivitatea.

### 3. Oferta și ciorna trebuiau să rămână în mesaje

> **Andrei:** După ce trimiți un mesaj sau propui un contract, vreau să le regăsești în conversație, inclusiv în demo.

> **Asistent:** Da. Dacă trimiți mesajul sau propunerea în demo, conversația trebuie să rămână în Connect, ca s-o poți relua și după ce ieși din ea.

**Ce am verificat:** oferta acceptată trece în ciornă fără reintroducerea termenilor. Mesajele, ofertele și ciorna se redeschid din Connect după refresh în aceeași filă.

### 4. Juriul trebuia să poată intra direct

> **Andrei:** Juriul trebuie să poată intra fără cont. Păstrăm onboardingul și numele afișat, dar nu cerem autentificare pentru demo.

> **Asistent:** Da. Pentru demo, intri cu numele și onboardingul, fără ecranul Auth0. Conversațiile reale și datele private rămân protejate.

**Ce am construit:** două căi separate. Demo-ul pornește fără cont, iar zona cu date reale păstrează autentificarea.

### 5. QYS trebuia să răspundă cu AI, nu doar să aibă un buton

> **Andrei:** Vreau ca analiza AI să funcționeze în aplicație și să fie afișată sub numele QYS.

> **Asistent:** În interfață îl numim **QYS**. Îl leg separat de catalog, ca să fie clar când ai un rezultat AI live, și păstrez limita comună de 1 $.

**Ce am verificat:** o analiză QYS din producție a returnat cinci artiști cu surse. QYS interpretează precedentele din catalog, iar rezultatele nu confirmă tarife sau disponibilitate.

### 6. Cinci bucle de îmbunătățire

> **Andrei:** Facem cinci runde. După fiecare implementare, Astra reanalizează aplicația, identifică următoarea îmbunătățire și o testăm înainte să trecem mai departe.

După fiecare rundă am verificat versiunea rezultată, am ales următorul punct care încurca utilizatorul, l-am schimbat și am retestat traseul. Cele cinci bucle au adus paleta aubergine/os/cer, căutarea din brief într-un click, păstrarea comparației când deschizi raportul, afișarea prețului și a pasului următor în negociere și remedierea unui ecran alb după login pe browsere mai vechi.

La final, [versiunea publicată după cele cinci runde](https://github.com/raducanuandrei/Militari-HACK/commit/5d187bfaf497215e069428a4b17eacb589dceda7) trecuse **281 de teste și 8 trasee în browser**. Demo-ul fără cont și QYS au venit în iterațiile ulterioare.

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
