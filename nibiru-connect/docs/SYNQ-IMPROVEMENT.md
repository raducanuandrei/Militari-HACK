# SYNQ: de la brief la o decizie, nu încă un dashboard

**Pentru cine:** întâi un organizator de festival sau o agenție care trebuie să aleagă parteneri pentru o campanie. Fluxul se adaptează apoi la Brand, Artist și Creator, fără patru aplicații paralele.

**Problema acum:** Descoperă începe cu Membri / Potriviri / Catalog, apoi încă o alegere între catalog și online, după care urmează filtrele. Îi cere omului să știe cum am organizat noi datele înainte să poată spune ce vrea. Profilul pune setări reale lângă „Echipă” și „Integrări” simulate.

## 0. Stabilitate, înainte de redesign

Reproducem traseul login → întoarcere din Auth0 → Descoperă cu un cont acceptat de test, în Brave/Chrome și pe mobil. Testăm și reîncărcarea în timpul unui deploy. Dacă lipsește un asset sau încărcarea eșuează, utilizatorul vede ce poate face, nu un ecran alb. Înregistrarea și autentificarea sunt două probe distincte. Fără resetări ale sesiunii sau ale bazei de date ca remediu implicit.

## 1. Descoperă începe cu un brief

O singură acțiune principală. Pentru un festival: „Completez lineupul” sau „Caut sponsori”, apoi trei răspunsuri: obiectiv, loc/dată și ce contează cel mai mult. Păstrăm preferințele existente; filtrele avansate și sursa rezultatelor rămân accesibile, dar ies din calea principală. Folosim un singur ecran de referință pe laptop și pe telefon înainte să atingem toate paginile.

## 2. Shortlist editorial, construit pentru o alegere

Două–trei opțiuni cu fotografie unde avem o sursă potrivită, un motiv pentru brief, o dovadă și ce rămâne de confirmat. Păstrăm negrul, logo-ul bej și violetul pentru acțiune, folosim ierarhie tipografică și mai puține carduri de același tip. Pe laptop, raportul stă lângă rezultate; pe mobil se deschide ca o fișă. Nu inventăm tarife, disponibilitate, risc sau cifre de audiență. Etichetăm sursa catalog sau online; o ipoteză AI nu devine dovadă.

## 3. Semnătura SYNQ: „Ce se întâmplă dacă planul se schimbă?”

În dosarul/campania existentă, un scenariu precum „Artistul se retrage” arată livrabilele afectate, alternativele și ce condiții trebuie reconfirmate. Nicio înlocuire, modificare contractuală sau trimitere automată. Nu reconstruim Connect, contractele sau Finance. Scoatem echipa și integrările simulate din fluxul principal de profil, fără să pretindem că sunt integrări reale.

## Criteriul primei versiuni

O persoană nouă poate merge de la „Festival” la două opțiuni comparate, găsește o sursă și un risc concret și vede următoarea acțiune în sub 90 de secunde, fără îndrumare, atât RO cât și EN, pe laptop și mobil. Păstrăm verificările pentru chat, ofertă și dosarul agreat. Nu punem plăți sau Gemini live în această etapă.

Iterațiile rămân pe `feat/synq-radu-web`. Începem cu o singură experiență completă, nu cu un redesign cosmetic al întregii aplicații.
