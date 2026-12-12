# Nibiru Sync · [DATE DEMO FICTIVE]

## Instrumente și contribuții

OpenAI Codex a adaptat aplicația din main, folosind machetele și discuția Gemini din design drept referințe. A generat interfața de acces, profilul, clasamentul, grafica SVG, adaptări responsive și de export, testul pentru alcool, backendul, integrarea AI, randarea video, sunetul sintetizat și documentația de integrare. Codul motorului și ecranele de bază provin din acest repo. Commitul inițial al prototipului Deal Room creditează Claude Opus 5.5 pentru structura web și motorul determinist; această atribuire nu cuantifică partea reutilizată în SYNQ. În SYNQ, catalogul folosește precedente istorice din surse publice și [imagini ale unor terți, cu atribuire](../apps/web/public/partner-portraits/credits.html). Aceste precedente nu confirmă disponibilitatea, interesul sau existența unor conturi ale artiștilor în aplicație. Datele din dashboardul demonstrativ sunt fictive.

În aplicație, modelul configurat de echipă extrage datele și motivele din brief și redactează conceptul propunerii la cerere. Prețurile, stările și clauzele inițiale sunt calculate local. Fără cheie, aplicația folosește exemplul salvat sau completarea manuală. Nu prezentați acest mod drept inferență AI live.

## Dependențe

- Interfață și instrumente MIT — React, React DOM, Scheduler, Vite, plugin React, Vitest, Oxlint, tipuri Node și React, Prettier. TypeScript este Apache-2.0. Lucide React folosește ISC și include iconițe Feather sub MIT.
- Server — FastAPI, Pydantic și pypdf (MIT pentru primele două, BSD-3-Clause pentru pypdf), Starlette, Uvicorn, HTTPX, itsdangerous și python-dotenv (BSD), Authlib (BSD-3-Clause pentru versiunea folosită, verificați licența distribuției instalate), Pillow (HPND), imageio-ffmpeg (BSD). FFmpeg și codecurile au licențe separate. Proiectul nu redistribuie executabilul FFmpeg.
- Testare locală în Edge prin Playwright (Apache-2.0). Versiunile sunt în apps/web/package-lock.json și backend/requirements.txt. Păstrați fișierele de licență din distribuții.

## Extinderea Nibiru Sync

Codex a implementat navigarea, sumarul, salvarea locală și editarea campaniilor, contul, clasamentele, rapoartele CSV și testele pe baza celor șase machete din design. Instrumentul integrat ImageGen a generat fundalul original din [apps/web/public/festival.png](../apps/web/public/festival.png). Promptul final a fost

> Use case: photorealistic-natural. Asset type: ultra-wide background photograph for a premium Romanian electronic festival app. A fictional spectacular summer festival at midnight, centered futuristic angular stage of multiple violet LED panels at 52% x and 65% y, viewed from the back over a vast crowd of tiny dark anonymous silhouettes with hands up, violet beams cutting through haze and a few very bright white-violet and gold firework bursts above the central stage. Dramatic editorial event photography, realistic, dark cinematic near-black sky and deep purple light. Stage and all detail concentrated in middle third, darker left and right thirds for text overlays. Wide 16:9 horizontal landscape, edge-to-edge. No text, letters, logos, watermarks or UI. No recognizable faces.

## Extinderea B2B

Un agent GPT-6.3 Astra (Ultra) a planificat fluxul și punctele de integrare. Patru agenți GPT-6.2 Sol (High) au implementat traseul de descoperire, catalogul cu surse, analiza economică și răspunsul la ofertă; integrarea și verificările au fost coordonate separat. Exemplele de campanii sunt referințe publice, nu date despre rezultate ale produsului și nu indică relații cu brandurile. Nu au fost importate cod sau date din proiectele alternative studiate. Modul de căutare opțional nu este necesar pentru a parcurge fluxul cu exemplele publice incluse; nu prezentați catalogul drept căutare web live.

## Finance Core & Deal Economics

Patru agenți GPT-6.3 Astra (Ultra) au lucrat în paralel la calcule și modele, backend, interfață, respectiv teste de integrare. Asistentul principal a verificat baza Git, a coordonat integrarea și testarea. Nu s-au adăugat dependențe de producție pentru acest modul.
