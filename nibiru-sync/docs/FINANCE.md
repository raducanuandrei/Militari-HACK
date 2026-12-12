# Finance Core & Deal Economics

Bază de integrare: `raducanuandrei/Militari-HACK`, adaptare pe commitul SYNQ `7a4f9e2afed907f1913e82fcdf8b7665fe6df5b3`, aplicația `nibiru-sync/`. Implementarea inițială a fost verificată separat pe baza solicitată `49d5d53`. Modulul nu procesează plăți, nu semnează contracte și nu modifică stările Connect.

## Model și reguli

- **Propus**: termenii reviziei ofertei, nu o obligație. Onorariul, drepturile, exclusivitatea și alte costuri se separă; totalul se afișează numai când este cunoscut. Pentru un cost care nu se aplică se poate folosi zero explicit; pentru un cost necunoscut nu.
- **Angajat**: se bazează doar pe un acord separat, cu termeni financiari expliciți. Interesul sau contraoferta din Connect nu sunt acorduri. Dovada introdusă manual este o declarație a operatorului, nu o verificare externă de către Nibiru Sync.
- **Plăți înregistrate**: înregistrări manuale cu referință, dată și sumă. Nu înseamnă decontare bancară. Soldul se afișează doar dacă datele necesare există și monedele sunt compatibile.
- Valorile monetare se calculează în unități minore întregi. Oportunitatea rămâne stabilă de-a lungul reviziilor; proveniența identifică revizia relevantă. Nu se însumează monede diferite. Connect are termeni de ofertă în EUR în această bază; afișarea unei alte monede ca EUR nu este permisă.
- Pragul folosește clienți **incrementali**, nu clienți atribuiți. €3.000 + €1.050 + €450 = €4.500 (450.000 cenți); la €10 contribuție incrementală/client, pragul este 450 clienți. ROI-ul calculat din ipoteze e un scenariu. Pentru ROI măsurat sunt necesare date verificate; valoarea media estimată nu e venit financiar.

## API și stocare

- Rută privată: `POST /api/v1/partners/finance/{summary|breakdown|agreements|payments}`. Inclusiv cererea de citire transmite tokenul de administrare în corpul JSON, nu în URL. Sunt necesare sesiunea autentificată, aceeași origine și tokenul privat al ultimei revizii. Dezactivată în modul `AUTH_DISABLED=true`. Răspunsurile nu sunt cache-uite.
- `finance_breakdowns` ține defalcarea pentru o revizie și reconciliază totalul cu oferta. `finance_entries` ține separat acordul și plățile, păstrând referința, data efectivă, data înregistrării și revizia de origine. Tabelele sunt create la prima folosire în baza SQLite Connect (`NIBIRU_OFFERS_DB`).
- Un singur acord atestat per oportunitate, nu unul per contraofertă. Repetarea unei cereri identice nu dublează înregistrarea. Plățile distincte folosesc referințe distincte; o a doua înregistrare cu aceeași referință și alte valori este refuzată. Istoricul este nemodificabil în acest modul; corecțiile, stornările și înlocuirea acordurilor sunt lucru separat.
- Dacă totalul plăților depășește angajamentul, restul de plată este zero și interfața semnalează diferența; nu se generează rambursări.
- Nu există o sursă verificată conectată pentru venituri sau clienți incrementali măsurați. Calculatorul poate primi o măsurătoare verificată dintr-o integrare viitoare; astăzi, UI afișează rezultatele măsurate ca necunoscute. Ipotezele de simulare și EMV-ul rămân private și nu sunt salvate în registru.

## Integrare și verificare locală

Din `nibiru-sync/`, cu Node 24 și Python 3.12:

```sh
npm --prefix apps/web ci
npm --prefix apps/web test
npm --prefix apps/web run lint
npm --prefix apps/web run build
python -m venv .venv
.venv/bin/python -m pip install -r backend/requirements.txt
.venv/bin/python -m unittest $(find backend -maxdepth 1 -name 'test_*.py' | sed 's@/@.@g; s/\.py$//' | sort)
```

Pentru fluxul privat, configurează Auth0 conform [`README.md`](../README.md) și pornește `.venv/bin/python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000`. Nu pune cheile sau baza SQLite în Git. Pe Windows PowerShell, folosește executabilul `.venv\Scripts\python.exe`. Folosește o bază de date locală separată pentru testare și doar date fictive.

1. Din fluxul existent de oportunități, verifică defalcarea internă și scenariul. Creează o ofertă, apoi verifică secțiunea Finance din linkul **privat** de gestionare.
2. Verifică separat linkul destinatarului, într-o sesiune delogată: arată doar termenii ofertei, nu ipotezele, acordurile, plățile sau bugetul intern.
3. Un răspuns de interes sau o contraofertă nu angajează nicio sumă. Într-un mediu de test, înregistrează o referință fictivă la un acord extern confirmat și o plată fictivă; verifică soldul și reîncarcă pagina.
4. Pe telefon, fără derulare orizontală, verifică etichetele în română și engleză și că sumele necunoscute nu apar ca zero.

## Limite și puncte de coordonare

- Etichetele Finance urmează selectorul RO/EN din `LocaleProvider` al aplicației SYNQ. Nu există un al doilea selector și nu se schimbă componentele globale de limbă sau navigare.

- Fluxul Connect de referință nu conține un registru de acorduri confirmate extern sau un model de membri pe organizații. Finance nu deduce niciunul din răspunsuri, tokenul public sau din date trimise de browser. Permisiunile pentru registre partajate la nivel de organizație necesită o sursă verificată de apartenență și o decizie comună cu echipa Auth/Connect.
- Nu include Cash Flow Simulator, modul de contracte, semnături electronice, procesator de plăți sau verificarea automată a tranzacțiilor.
