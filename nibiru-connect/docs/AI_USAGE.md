# Nibiru Sync · [DATE DEMO FICTIVE]

## Instrumente și contribuții

OpenAI Codex a adaptat aplicația din main, folosind machetele și discuția Gemini din design drept referințe. A generat interfața de acces, profilul, clasamentul, grafica SVG, adaptări responsive și de export, testul pentru alcool, backendul, integrarea AI, randarea video, sunetul sintetizat și documentația de integrare. Codul motorului și ecranele de bază provin din acest repo. Nu au fost importate melodii, artiști sau sigle externe.

În aplicație, modelul configurat de echipă extrage datele și motivele din brief și redactează conceptul propunerii la cerere. Prețurile, stările și clauzele inițiale sunt calculate local. Fără cheie, aplicația folosește exemplul salvat sau completarea manuală. Nu prezentați acest mod drept inferență AI live.

## Dependențe

- Interfață și instrumente MIT — React, React DOM, Scheduler, Vite, plugin React, Vitest, Oxlint, tipuri Node și React, Prettier. TypeScript este Apache-2.0. Lucide React folosește ISC și include iconițe Feather sub MIT.
- Server — FastAPI, Pydantic și pypdf (MIT pentru primele două, BSD-3-Clause pentru pypdf), Starlette, Uvicorn, HTTPX, itsdangerous și python-dotenv (BSD), Authlib (BSD-3-Clause pentru versiunea folosită, verificați licența distribuției instalate), Pillow (HPND), imageio-ffmpeg (BSD). FFmpeg și codecurile au licențe separate. Proiectul nu redistribuie executabilul FFmpeg.
- Testare locală în Edge prin Playwright (Apache-2.0). Versiunile sunt în apps/web/package-lock.json și backend/requirements.txt. Păstrați fișierele de licență din distribuții.

## Extinderea Nibiru Sync

Codex a implementat navigarea, sumarul, salvarea locală și editarea campaniilor, contul, clasamentele, rapoartele CSV și testele pe baza celor șase machete din design. Instrumentul integrat ImageGen a generat fundalul original din [apps/web/public/festival.png](../apps/web/public/festival.png). Promptul final a fost

> Use case: photorealistic-natural. Asset type: ultra-wide background photograph for a premium Romanian electronic festival app. A fictional spectacular summer festival at midnight, centered futuristic angular stage of multiple violet LED panels at 52% x and 65% y, viewed from the back over a vast crowd of tiny dark anonymous silhouettes with hands up, violet beams cutting through haze and a few very bright white-violet and gold firework bursts above the central stage. Dramatic editorial event photography, realistic, dark cinematic near-black sky and deep purple light. Stage and all detail concentrated in middle third, darker left and right thirds for text overlays. Wide 16:9 horizontal landscape, edge-to-edge. No text, letters, logos, watermarks or UI. No recognizable faces.

## Connect Hub

Codex a integrat conversațiile, simularea locală, fluxul comercial, serverul, testele și documentația în proiectul existent. Pentru interfață a folosit componentele și paleta aplicației. Nu a generat adrese de sponsori.

La cerere, asistentul de redactare transmite modelului configurat tipul mesajului, tonul, datele campaniei, propunerea și, în modul autentificat, până la trei texte recente din conversația autorizată. Nu transmite fișierele atașate. Administratorul trebuie să verifice politica de date a furnizorului înainte de utilizarea datelor reale. Răspunsul conține numai text editabil. Modelul nu are instrumente de trimitere, acces la SMTP sau autoritate asupra prețului și eligibilității.

HTML-ul autonom folosește șabloane locale pentru șase intenții și patru tonuri. În aplicația cu server, aceleași șabloane sunt rezerva pentru lipsa cheii, erori sau răspunsuri invalide. Solicitarea de modificări, acceptarea v2 și sugestia de întâlnire din demo sunt evenimente programate determinist. Niciun furnizor extern nu confirmă aceste evenimente.
