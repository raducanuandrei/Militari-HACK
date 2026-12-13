# SYNQ · Cercetare comparativă pentru potriviri / Comparative match research

## RO · Ce ar trebui să primească utilizatorul

În **Descoperă → Potriviri**, rolul propriu, rolul căutat și obiectivul formează contextul comparației. De exemplu, un festival care își completează line-up-ul vede formatul scenic, genul și aparițiile documentate. Un brand care caută o colaborare cu un artist vede dovezile de activări comparabile și întrebările despre livrabile, drepturi și exclusivitate. Intenția de căutare nu dovedește compatibilitatea.

Pentru **2–3 artiști**, raportul arată pe aceleași criterii:
- **Documentat:** faptul concret, sursa publică și data evenimentului dacă sursa o precizează.
- **De ce se potrivește:** inferența pentru brief-ul ales și pe ce dovadă se bazează.
- **De ce ai putea alege alt candidat:** diferența de gen, format sau forța dovezii. Nu penalizăm lipsa de informații ca și cum ar fi o incompatibilitate.
- **De confirmat:** tariful pentru data și formatul cerute, disponibilitatea, riderul, drepturile, datele reale de audiență. Un precedent istoric nu confirmă niciunul.

Exemplu: pentru o scenă de rock alternativ, agenția lui [byron](https://overground.ro/roster/byron/) documentează concerte de festival și producție simfonică. Pentru un slot dance, agenția descrie [DJ Project](https://globaltalentunited.com/talents/dj-project/) ca duo dance cu colaborări vocale. Sunt argumente pentru sloturi diferite, nu pentru un clasament universal sau o estimare de bilete.

## EN · How to extend research to every artist

1. **Inventory the 14 catalog artists.** Key by stable artist ID, not display name. Include the cross-category comedy listing. Distinguish catalog, web-discovered and listed member records; do not merge on a loose name alone.
2. **Verify reusable facts.** For each entity, gather official event programmes, artist/agency pages and campaign case studies. Save the exact claim, source URL, event date if known, date checked, format and market. Keep shared evidence shared; show a tie if two artists cannot be distinguished. Recheck links before publishing a corpus update.
3. **Compare against the brief.** Map each goal to a small set of explicit criteria. Show unknowns separately, and cite the fact next to the conclusion. Store facts independently of the user's brief so switching festival → brand or RO → EN does not require more paid calls.
4. **Only then extend to web refresh.** Make refresh an explicit action, with identity disambiguation, bounded queries, a server-enforced shared quota before each paid request and observable coverage/failures. Cache public facts, not private briefs. Keep provider disabled by default until the live quota and output validation are tested. Do not send internal budget, private account data or contact messages to the research provider.
5. **Release checklist.** Test Festival → Artist versus Brand → Artist in RO and EN; compare two sourced records and one with insufficient evidence. Verify stale search state cannot change an existing report's brief, past appearances never become current availability or a quote, the Discover contact action remains reserved, and private member chat still opens in Connect.

The catalog and live refresh are different modes. Don't label a locally derived comparison as fresh web research.

## Cele cinci revizii ale acestei versiuni

| Runda | Ce s-a găsit | Ce s-a schimbat |
|---|---|---|
| 1. Intenție și acoperire | Obiectivul implicit de concert era interpretat ca promovare dacă se sărea onboardingul. Catalogul se oprea după zece rezultate. | Obiectivul trimite contextul corect în raport; paginarea locală păstrează selecția și adaugă rezultate fără duplicate. |
| 2. Calitatea dovezilor | Un gen comun putea favoriza un artist chiar dacă nu avea precedent pentru obiectiv. | Raportul cere dovezi pentru acel obiectiv sau nu departajează. Comparația propune o verificare concretă. |
| 3. Comparație accesibilă | Checkboxurile identice nu spuneau care candidat e selectat sau câți mai poți adăuga. | Fiecare control are numele candidatului, lista arată progresul și comparația întoarce focusul la închidere. |
| 4. Festivaluri | Trecerea în catalog pierdea obiectivul ales, iar un context temporar putea fi confundat cu cel din profil. | Catalogul arată obiectivul RO/EN și ce trebuie verificat; un obiectiv temporar nu rescrie preferințele. |
| 5. Rezultate online | Raportul bazat pe surse ascundea și propunerea Gemini din rezultatul online. | Propunerea AI apare separat, fără s-o tratăm ca dovadă. Cercetarea live nu este activată de această schimbare. |
