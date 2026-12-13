# QYS: analiză pe catalogul documentat

QYS este funcția de analiză AI a demo-ului public. Folosește precedente din catalog și explică potrivirea, un compromis și o întrebare pentru fiecare candidat. Nu pretinde că a rulat Google Search, că un candidat e disponibil sau că poate confirma un tarif. Sursele și fotografiile documentate provin din catalog, nu din URL-uri inventate de model.

În Vercel, pe Production: `GEMINI_API_KEY` ca secret, `NIBIRU_ENABLE_QYS=1` și conexiunea Turso deja configurată. Cheia nu ajunge în browser. Oprește pilotul prin dezactivarea flagului și redeploy; nu reseta registrul sau baza ca să reînnoiești bugetul. Rutele private păstrează autentificarea.

- Model stabil fixat: Gemini 3.5 Flash-Lite, `generateContent`. Maximum 9.000 octeți de prompt, text, fără tool-uri plătite sau retry, 2.048 tokeni de output ceruți, gândire minimă. [Tarifele modelului](https://aistudio.google.com/docs/pricing#gemini-3.5-flash-lite) și limita modelului se revalidează înainte de alt model sau activarea unor tool-uri.
- Maximum cinci cereri globale noi, cu o rezervă conservatoare de 0,20 USD per apel pentru bugetul demo de 1 USD. Nicio cerere plătită dacă scrierea în registru eșuează. Cererile identice deja finalizate primesc răspunsul salvat, fără apel plătit nou; cererile simultane pot folosi două locuri, fără a depăși plafonul de cinci.
- Numai filtre publice și explicații catalogate. Numele de onboarding, datele private, bugetul, conversațiile, emailurile și linkurile modelului nu sunt trimise furnizorului.
