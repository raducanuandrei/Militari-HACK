# SYNQ · carduri cu cercetare Google

`POST /api/v1/partners/research` păstrează răspunsul text existent. Cu
`structured: true`, un cont autentificat și aprobat poate cere și `cards`
(cel mult 5) când deploymentul a activat explicit
`NIBIRU_ENABLE_STRUCTURED_RESEARCH=1` și modelul acceptă Google Search cu JSON Schema.
Funcționalitatea combinată este documentată de Google ca preview pentru anumite
modele Gemini 3/4 ([Structured outputs with tools](https://aistudio.google.com/docs/structured-output#tools),
[Google Search grounding](https://aistudio.google.com/docs/google-search)).
Nu activa flagul până când forma adnotărilor și limitele de consum sunt verificate
cu acel model în staging. Testele folosesc răspunsuri simulate, fără apel plătit.

- Motorul primește filtre publice normalizate și rol/limbă, nu notițe, bugete,
  emailuri sau date din cont. Nu salvează rezultatul în director.
- Candidatul apare numai cu identitate citată. Fiecare observație trebuie
  acoperită de o adnotare a furnizorului; sursele trebuie afișate lângă rezultate
  și widget-ul Google de sugestii păstrat. Adnotările nu sunt o confirmare a
  disponibilității, tarifului, interesului sau rezultatelor viitoare.
- Scorul este o euristică de potrivire, nu o probabilitate. Ponderile se schimbă
  cu obiectivul. Se afișează numai când toate cele trei criterii au dovezi și
  acestea sunt atribuite la cel puțin două gazde distincte. Fără dovezi,
  criteriul lipsește, iar scorul este `null`.
- Fotografiile vin doar din catalogul revizuit, cu identitate și domeniu
  corespunzătoare sursei; altfel se arată inițiale. Nu acceptăm URL-uri de
  fotografie inventate de model și nu afișăm o altă persoană „aproximativă”.
- Un contact apare numai ca disponibilitate + pagina oficială a canalului
  comercial aprobat. Adresa propriu-zisă nu e returnată în răspunsul Gemini;
  un canal neconfirmat nu e înlocuit cu o adresă estimată. Nu este încă un
  proces de descoperire/verificare automată a adreselor, și nu trimite mail.
