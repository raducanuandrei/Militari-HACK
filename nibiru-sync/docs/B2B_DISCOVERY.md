# Descoperire de parteneri B2B

## Carduri din catalog

`POST /api/v1/partners/discover` funcționează fără servicii externe. Catalogul conține 12 branduri, 14 artiști și 11 creatori, cu referințe publice. Exemplu pentru a reproduce un caz real de filtrare (detaliile evenimentului sunt ipotetice):

```json
{
  "title": "Beach, Please!", "targetKind": "artist",
  "category": "Muzică și festivaluri", "genres": ["Trap", "Hip-hop"], "artistType": "solo",
  "city": "Costinești", "audience": "Fani trap, hip-hop",
  "goal": "Expunere", "budgetEur": 9000, "eventDate": "2027-07-14"
}
```

- `targetKind`, nișa și tipul de artist, dacă este ales, delimitează catalogul. Genurile selectate sunt preferințe de ordonare alternative, împreună cu orașul, obiectivul, descrierea publicului și contribuția. Dacă un criteriu nu e documentat, raportul îl evidențiază. Costul și disponibilitatea nu sunt deduse din buget ori din dată. Apar drept condiții de confirmat; nu se fac rezervări.
- Primești cel mult cinci carduri în `partners`, apoi cel mult cinci în `reserve`. „Skip” consumă întâi rezerva. `hasMore` semnalează opțiuni dincolo de aceasta. Pentru o nouă pagină clientul trimite `excludeIds` și/sau `excludeNames` pentru opțiunile afișate sau respinse. Nu se completează artificial lista. La epuizare rămân mai puține carduri.
- MGK666 are un [anunț de concert din Costinești](https://m.iabilet.ro/bilete-arena-de-vara-costinesti-concert-mgk666-67067/) și un [canal profesional public](https://www.mgk666.ro/), nu un tarif verificat. Referințele istorice ale altor artiști provin inclusiv din [arhiva Beach, Please!](https://beach-please.ro/previous-editions). Un site de bilete nu este tratat drept agent de booking.
- `fit` (0–100): 30 pentru nișă, 20 pentru gen comun, 15 pentru precedent local, 10 pentru obiectiv, până la 15 pentru termeni comuni în titlu/public și 10 pentru contribuții (5/termen). Pentru egalități: mai puține incertitudini, apoi genul exact și numele. Lipsa unui câmp nu indică incompatibilitate, dar nu aduce puncte.
- `risk` (0–100): 20 pentru tarif necunoscut, 20 pentru dată neconfirmată, 15 pentru lipsa canalului verificat, apoi criterii cerute, dar nedocumentate: 15 gen, 10 oraș, 10 obiectiv, 10 public. Aceste scoruri explică ordonarea. Nu sunt probabilități, verificări reputaționale sau estimări de venituri.
- Pentru fotografii sunt permise numai resurse locale aprobate, cu atribuirea din `apps/web/public/partner-portraits/credits.html` și corespondențele din `discovery_catalog.py` / `portraits.ts`. Un profil fără drepturi de imagine verificate rămâne fără fotografie.

## Cercetare la cerere: Gemini + Google Search

`POST /api/v1/partners/research` acceptă același brief plus `webResearch: true` și, opțional, `partnerName` din catalogul corespunzător. Rulează doar la solicitare explicită, prin aplicația proprie cu autentificare, aceeași origine și HTTPS. Când inițiatorul bifează explicit cercetarea, căutarea live pornește odată cu căutarea din formular. Fără bifă, la Skip, în Alerte sau în modul local `AUTH_DISABLED=true`, nu rulează.

Înainte de activare, verifică [termenii API](https://ai.google.dev/gemini-api/terms#grounding-with-google-search), regiunile eligibile și bugetul. Aplicația trebuie să fie profesională, destinată exclusiv adulților, cu acces controlat. În SEE, Elveția și Regatul Unit sunt necesare servicii plătite. Numai pentru un pilot aprobat, setează pe server (nu în Vite, nu în Git):

- `NIBIRU_ENABLE_GEMINI=1`, `GEMINI_API_KEY` și `NIBIRU_GEMINI_SUBJECTS` (lista de identificatori Auth0 `sub`, separați prin virgule, ai profesioniștilor 18+ autorizați). Fără aceste setări, raportul rămâne dezactivat.
- Opțional `NIBIRU_GEMINI_MODEL`, implicit `gemini-4-hydrogen`. Modelul trebuie să suporte [Google Search](https://ai.google.dev/gemini-api/docs/google-search) prin [Interactions](https://ai.google.dev/gemini-api/docs/interactions). O cerere poate declanșa mai multe căutări facturabile. Configurează limite la furnizor. Aplicația limitează **per proces** la 1 cerere simultană, 6 pe oră pentru fiecare cont și 12 pe oră total, fără reîncercări, maximum 35 s și 256 KiB. Aceste limite nu garantează un plafon de cheltuieli.
- Spre Google pleacă numai etichete publice din liste server (tip, nișă, oraș, obiectiv, gen) și, după caz, numele public al profilului selectat. Nu trimitem titlul, descrierea publicului, datele contului, contribuția, data sau bugetul. Pentru zone necunoscute se folosește România; genul necunoscut se omite. Cererea folosește `store:false`; Google poate totuși păstra solicitarea și răspunsul 30 de zile conform termenilor de grounding.
- Răspunsul se prezintă doar solicitantului, integral, separat de carduri, cu sugestiile Google și sursele asociate. Fără analiză automată, colectare de linkuri, cache, tracking, inserare în oferte, mesaje sau alerte. Nu activa înregistrarea sesiunii sau a conținutului pentru aceste ecrane. Un raport incomplet, fără citări ori cu un șablon de sugestii neacceptat este refuzat integral. Nicio cerere reală nu este necesară pentru testele automate; un test cu serviciul plătit rămâne necesar înainte de activare publică.

## Compatibilitate

Vechea cale API Brave Answers este distinctă, dezactivată implicit. Este invocată doar dacă se apelează direct `/discover` cu `webResearch:true`, configurația separată `NIBIRU_ENABLE_LIVE_RESEARCH=1` și `NIBIRU_BRAVE_ANSWERS_KEY`, plus sesiune autentificată. Nu configura aceste variabile pentru Gemini. Rezultatele Brave nu alimentează catalogul.

## Teste locale

```sh
python -m unittest backend.test_discovery backend.test_discovery_v2 backend.test_watch backend.test_main backend.test_offers -q
```
