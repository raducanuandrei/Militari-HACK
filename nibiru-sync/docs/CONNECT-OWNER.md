# Connect: negociere fără date simulate

În aplicația autentificată, deschide **Connect**. Filtrează după proiect,
partener sau stare. Vezi cele mai recente 20 de negocieri din cont, câte
un rând pentru fiecare. Alege una pentru cronologie. O ofertă „creată”
nu înseamnă că a fost expediată, iar interesul nu înseamnă contract.

1. Creează o ofertă din analiza colaborării. Păstrează **linkul de
   administrare** în siguranță. Trimite doar linkul pentru partener.
2. Partenerul poate răspunde o dată prin linkul său în maximum 14 zile.
   Pentru detalii, deschide linkul tău privat în aceeași aplicație sau
   lipește-l în Connect → Detalii private. Ai nevoie și de contul proprietar.
3. După o contraofertă, poți modifica suma, activarea sau livrabilele și
   genera o versiune nouă. Nu poți schimba proiectul, partenerul sau plătitorul.
   Fiecare versiune are alte două linkuri. Salvează noul link privat înainte de
   a ieși. Nu există recuperare a linkului în clar din baza de date.
4. Folosește „Scrie partenerului” pentru o revenire fără termeni privați.
   Completează destinatarul și verifică mesajul. Pentru invitația cu linkul
   de răspuns, folosește direct „Mesaj de invitație” sub linkul nou.
   O revenire în calendar descarcă doar un fișier personal .ics. Nu există
   expediere automată. După un refuz nu oferim acțiuni de revenire.
5. Conectarea Gmail este disponibilă și în Profil. Vezi [GMAIL.md](GMAIL.md)
   pentru consimțământul OAuth și configurarea serverului. Mesajele primite
   pe Gmail rămân în Gmail. Numai răspunsurile prin link apar în Connect.

## Integrare

- Numai mediul **FastAPI autentificat**, cu același origin HTTPS și cu
  `NIBIRU_OFFERS_DB` pe volum privat persistent. Nu activa în demo, GitHub
  Pages sau un pilot de cercetare fără sesiuni. Nu loga căile cu tokenuri,
  antetele de autentificare, conținutul cererilor sau linkurile private.
- `GET /api/v1/partners/offers/inbox` este read-only. Proiecția include
  doar ID opac, proiect, partener, stare și date. Fără sume, note sau linkuri.
- `GET /api/v1/partners/offers/owner/{token}` include pentru proprietar
  condițiile versiunii și datele versiunilor anterioare, nu linkurile lor.
- `POST /api/v1/partners/offers/revisions` cere sesiunea și un JSON cu
  `ownerToken`, `cashAmount` (poate fi null), `activation`, `deliverables`.
  Unică tranzacție SQLite; prima versiune revizuită creează automat tabela
  de legături între amprente. Un rând per contraofertă revizuită, maximum
  20 de versiuni. Răspuns 201 identic cu crearea inițială; 409 dacă deja
  revizuită. Nu se transformă niciun răspuns în acceptare sau plată.
- Verificare: din `nibiru-sync`, rulează
  `python -m unittest backend.test_offers backend.test_offer_inbox backend.test_offer_revisions backend.test_gmail backend.test_main`,
  apoi `cd apps/web && npm test && npm run lint && npm run build`.
