# SYNQ · HACKSTAGE 2026 · Brand Partnerships

**Găsești parteneri. Crești împreună.**

SYNQ ajută brandurile, artiștii, creatorii și festivalurile să găsească parteneriate potrivite, să negocieze și să treacă de la oferta acceptată la o ciornă de contract. Echipele economisesc timp: nu mai refac aceeași comparație în Excel și nu mai caută prin e-mailuri ultima versiune a termenilor.

[Încearcă demo-ul public, fără cont](https://nibiru-sync-preview.vercel.app/?demo=1#discover) · [Codul aplicației](nibiru-connect/) · [Video de prezentare](docs/media/synq-prezentare.mp4) · [Jurnalul de lucru cu AI](docs/AI_BUILD_LOG.md)

## Ce poți încerca

1. **Alege rolul, partenerul și obiectivul.** Un brand poate căuta un alt brand, un creator sau un artist. Un artist poate căuta festivaluri. La intrarea în demo e suficient un nume afișat.
2. **Compară potrivirile.** Catalogul arată colaborări documentate. **QYS** analizează cu AI aceste surse și explică de ce s-ar potrivi un candidat și ce rămâne de verificat. O apariție anterioară nu confirmă tariful sau disponibilitatea de azi.
3. **Continuă în Connect.** Deschide **Mira Stelar**, un profil fictiv cu o negociere deja începută. Poți schimba suma, avansul, livrabilele, termenul, drepturile de utilizare și exclusivitatea.
4. **Generează ciorna.** Dacă accepți contraoferta de **1.400 €**, ciorna preia exact versiunea agreată: **420 € avans**, **980 € la livrare** și dreptul de a publica un clip organic timp de 30 de zile. Nu retastezi termenii.

## Ce aduce nou

Legăm motivul pentru care ai ales partenerul de ceea ce ai negociat cu el. Brandul poate găsi acces la un public nou, iar artistul o scenă sau o campanie potrivită. Echipa vede ce susține alegerea, ce rămâne o ipoteză și ce a fost agreat în ultima ofertă.

## Model de business propus

Abonament pentru echipele care gestionează mai multe campanii și **7% comision de succes** pe contractele încheiate și plătite. La o campanie internațională ipotetică de 100.000 €, comisionul ar fi 7.000 € venit brut pentru platformă. Este un exemplu, nu un tarif activ sau un contract câștigat.

## Ce este demonstrativ și ce urmează

Demo-ul nu trimite mesaje reale, nu semnează contracte și nu procesează plăți. Conversațiile fictive rămân în aceeași filă, inclusiv după refresh. Accesul la conturile private rămâne separat și autentificat. Pentru următoarea etapă propunem plăți pe etape printr-un furnizor de plăți și urmărirea obligațiilor după semnare.

## Cum am construit

React, TypeScript și Vite pentru interfață, FastAPI pentru backend, Turso/libSQL pentru datele persistente. Echipa a ales fluxurile și designul, iar instrumentele AI au asistat planificarea, implementarea, testarea și redactarea prezentării. QYS folosește un model AI pentru analiza precedentelor documentate.

Am construit în [cinci bucle](docs/AI_BUILD_LOG.md#6-cinci-bucle-de-%C3%AEmbun%C4%83t%C4%83%C8%9Bire): analiză, implementare, testare, apoi o nouă analiză pe versiunea rezultată.

- [Ghidul aplicației](nibiru-connect/docs/SYNQ-WEB.md)
- [Folosirea AI și dependințe](nibiru-connect/docs/AI_USAGE.md)
- [Creditele imaginilor din catalog](nibiru-connect/apps/web/public/partner-portraits/credits.html)
- [Fragmente din conversațiile de lucru și prompturi reformulate](docs/AI_BUILD_LOG.md)

## Versiunile din timpul hackathonului

Demo-ul de mai sus rulează aplicația integrată din `nibiru-connect/`. Clipul prezintă un prototip anterior. [Versiunea istorică fixată pentru primul review](https://github.com/raducanuandrei/Militari-HACK/tree/e1ea4143df505ef32772cac3a91df30e16dc09ed/nibiru-sync) rămâne accesibilă separat.
