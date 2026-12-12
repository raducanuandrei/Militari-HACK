# Nibiru: de la brief la contact
Pista HACKSTAGE 3: Brand Partnerships. Aplicația combină React, TypeScript și Vite cu un API Python/FastAPI. Fișierul HTML offline al echipei este separat de acest flux.

## Flux și reguli
1. Interesele depind de tab: sectoare la branduri, genuri la artiști, teme de conținut la creatori. Schimbarea tabului nu contaminează selecția altuia.
2. Catalogul de precedente e un mod distinct. În modul live, caută întâi identități și fapte publice, apoi cere un raport structurat. Nu prezenta catalogul ca răspuns AI, inclusiv la lipsă de rezultate, erori sau timeout.
3. Pentru fiecare rezultat: diferențiază precedentul verificabil, ideea de activare și necunoscutele. Bugetul, data, audiența și ROI nu se deduc din lipsa de informații. Nu afișa procente fără bază explicabilă. Favorizează 5 rezultate distincte, fără a umple lista cu recomandări mai slabe inventate.
4. Generează textul separat de imagini: un ID exact de entitate poate primi siglă sau fotografie cu sursă verificată. Fără potrivire exactă sau sursă autorizată, afișează inițiale, nu un logo inventat.
5. Contactul arată canalul oficial și un mesaj editabil. Gmail, dacă este configurat, trimite un singur mesaj când utilizatorul confirmă destinatarul și conținutul; fără trimitere la căutare, Skip, deschiderea raportului sau automat la un reminder.

## Poarta de lansare
- Pe linkul public de test: fără chei, Gmail, trimitere sau salvări. Verifică Branduri → Retail alimentar, Artiști → Trap și Creatori → Video, inclusiv mobil la 320 și 390 px, tastatură, card, Contact și Înapoi.
- Pentru live: origine HTTPS dedicată, autentificare și listă de conturi autorizate, proiect Gemini cu acces și limite verificate, variabile exclusiv server-side. Un secret GitHub Actions nu ajunge automat în runtime. Nu pune valori în `.env.example`, Git sau bundle.
- Pentru Gmail: client OAuth separat, redirect exact, conturi de test autorizate, secret server-side, tokenuri izolate și stocare persistentă pentru protecția împotriva trimiterii duplicate. Testele folosesc un transport simulat. Nu este necesar accesul la inbox pentru a trimite.
- Înainte de deschiderea live: probează un brief public sintetic cu o căutare reală și verifică titlul, sursa, imaginea atribuită și că nu se pornește o a doua cerere la deschiderea raportului. Verifică și 429, zero rezultate și indisponibilitatea furnizorului.

## Pilot live (oprit implicit)
- `/api/v1/session` anunță disponibilitatea pentru utilizatorul conectat; `POST /api/v1/partners/live` cere consimțământ separat. Configurează `AUTH_DISABLED=false`, Auth0, `NIBIRU_ENABLE_GEMINI=1`, `GEMINI_API_KEY`, `NIBIRU_GEMINI_SUBJECTS` cu identificatorii Auth0 aprobați, `NIBIRU_WIKIDATA_CONTACT` cu o pagină de contact HTTPS și, opțional, `NIBIRU_GEMINI_MODEL`.
- Căutarea de identități folosește API Wikidata, cu date structurate CC0. Raportul Gemini propune activări din faptele returnate; nu este o analiză exhaustivă de presă și nu confirmă tarife sau disponibilitate. Nu trimitem descrierile libere ale organizatorului, bugetul, data sau e-mailul. [Date Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) · [Gemini structured output](https://ai.google.dev/gemini-api/docs/structured-output).
- Google Search Grounding din modul separat își afișează răspunsul original cu surse; nu îl folosim pentru a construi cardurile live. MCP poate fi util mai târziu dacă un asistent extern trebuie să apeleze Nibiru, dar nu este necesar ca aplicația să citească și să afișeze schema API proprie.
- Testele cu răspunsuri simulate demonstrează contractul aplicației, nu că furnizorii sau cheia pilotului sunt funcționali. Verificarea cu furnizorii reali rămâne obligatorie înainte de activare. Nu activa billing, nu crea abonamente și nu reutiliza chei publicate anterior.
