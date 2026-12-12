# NIBIRU SYNC — AI Entertainment Partnership Operating System

**NIBIRU SYNC** este o platformă B2B & Enterprise concepută pentru ecosistemul de entertainment (festivaluri, muzică, creatori și activări fizice), care automatizează configurarea, potrivirea (matchmaking) și măsurarea ROI-ului campaniilor de brand partnership 360°.

---

## 1. Funcționalități Principale (Dashboard)

### A. Command Center & KPI Telemetry
* **Total Partnership ROI & EMV (Earned Media Value):** Calculează în timp real valoarea media generată de campanie raportată la bugetul investit (ex. `3.8x – 4.2x ROI`), echivalând vizualizările organice, timpii de expunere pe scenele LED și mențiunile creatorilor în costuri media echivalente.
* **Deduplicated Unique Reach:** Afișează audiența netă unică, eliminând dublarea urmăritorilor comuni dintre artiști și creatori.
* **Live Venue Foot Traffic:** Corelează fluxul fizic de participanți din locație (NIBIRU / *Beach, Please!*) cu vârfurile de activitate de pe TikTok și Instagram Reels.

### B. AI 3D Synergy Matchmaker (`Brand × Artist × Creator × Venue`)
* **Smart Brand DNA Scanner:** Extrage automat industria, profilul demografic, tonul vizual și restricțiile de brand safety pornind de la URL-ul sau contul social al unui brand.
* **Matricea de Compatibilitate (Sync Score 0–100%):**
  1. *Sonic & Vibe Fit* — potrivirea dintre energia brandului și genul muzical al artistului;
  2. *Audience Overlap* — suprapunerea audienței brandului cu cea a talentelor;
  3. *Venue Fit* — zona fizică optimă de activare (*Nibiru Arena, Promenada, Berăria Nibiru, Main Stage*);
  4. *Category Exclusivity* — verificare automată a contractelor active cu competitori direcți (ultimele 90 de zile).
* **Interactive Budget & Reach Simulator:** Recalculează instantaneu distribuția bugetului între activarea fizică, integrarea muzicală și valurile de creatori.

### C. Live Computer Vision Brand Exposure Tracker
* **Detecție automată de logo-uri și produse:** Analizează fluxul video live de pe camerele scenelor și clipurile UGC din social media, detectând aparițiile vizuale ale sponsorilor chiar și fără etichetare (`@` sau `#`).
* **Dwell Time & Prominence Score:** Măsoară secundele exacte de expunere, poziția în cadru și scorul de încredere al detecției.

### D. Brand Activation Heatmap
* **Densitate și timp de staționare:** Vizualizează pe harta locației zonele cu cel mai mare trafic (*Main Stage, Skate Park, VIP Deck, Food Village*) și corelează prezența fizică cu volumul de conținut video generat din acele coordonate.

### E. UGC Brand Safety & One-Click Approval Pipeline
* **Audit automat al drafturilor:** Verifică videoclipurile creatorilor înainte de publicare (apariția produsului în primele 3 secunde, marcajul legal `#ad`/`#parteneriat`, drepturi muzicale și ton).
* **Affiliate & Conversion Tracking:** Generează link-uri și coduri promo unice per creator și urmărește conversiile în timp real.

### F. Sponsor Leaderboards & Interactive Pitch Builder
* **Clasament Live al Partenerilor:** Compară performanța sponsorilor după EMV, ROI și creșterea din ultimele 24–48 de ore.
* **White-Label Pitch Link:** Generează o pagină web interactivă sau un raport PDF gata de trimis către sponsor.

---

## 2. Metode și Tehnologii Inovatoare

1. **Multimodal Attribution (`Computer Vision + Audio Fingerprinting`):** Combină recunoașterea vizuală (VLM/YOLO) cu amprentarea audio pentru a detecta când o piesă a unui artist partener este folosită pe fundalul unui clip viral în care apare și produsul unui sponsor.
2. **Graph-Based Audience Deduplication:** Folosește modele probabilistice (*HyperLogLog* și *Jaccard Graph Clustering*) pentru a penaliza suprapunerea excesivă a urmăritorilor și a maximiza **Incremental Unique Reach**.
3. **Phygital Attribution Loop (`RFID/Cashless × Geotagged UGC`):** Corelează datele agregate și anonimizate de la punctele de activare din festival cu valurile de postări sociale georeferențiate.
4. **„Style-Locked” Generative Micro-Briefing:** Analizează transcrierile ultimelor 15–20 de clipuri virale ale fiecărui creator și generează hook-uri și scenarii scrise în stilul său natural.
5. **Dynamic Momentum Pricing:** Ajustează valoarea recomandată a pachetelor în funcție de rata de creștere a talentelor din ultimele 14 zile.

---

## 3. Arhitectura Tehnică & Stack

| Strat Arhitectural | Tehnologii | Rol |
| :--- | :--- | :--- |
| **Frontend & Data Viz** | Next.js 15 (React), TypeScript, Tailwind CSS, Recharts, D3.js, Mapbox GL | Interfață Dark Mode (*Cyber Ultraviolet & Acid Lime*), diagrame Venn și heatmap-uri interactive. |
| **Backend & Database** | Supabase (PostgreSQL + `pgvector`), FastAPI (Python) | Stocare relațională și căutare vectorială de compatibilitate prin similaritate cosinus. |
| **AI & Computer Vision** | Gemini API (Structured Outputs), YOLOv11, OpenCV, FFmpeg | Extragere *Brand DNA*, generare brief-uri și detecție logo-uri la 1 FPS din fluxuri video. |
| **Data Ingestion & Export** | Social APIs, Supabase Realtime (WebSockets), React-PDF | Actualizare live a metricilor și export instant de propuneri comerciale. |

---

## 4. Structura Bazei de Date (PostgreSQL / Supabase)

```sql
CREATE TABLE talents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  role TEXT CHECK (role IN ('artist', 'creator')),
  network TEXT,
  reach BIGINT,
  engagement_rate NUMERIC(5,2),
  demographics_json JSONB,
  vibe_tags TEXT[],
  embedding VECTOR(768),
  base_fee NUMERIC(10,2)
);

CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  daily_footfall INT,
  audience_profile JSONB,
  sponsorship_tiers JSONB
);

CREATE TABLE campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_name TEXT NOT NULL,
  brand_dna_json JSONB,
  budget NUMERIC(12,2),
  selected_talents UUID[],
  selected_venue_id UUID REFERENCES venues(id),
  predicted_roi NUMERIC(5,2),
  unique_reach BIGINT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE cv_detections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID REFERENCES campaigns(id),
  video_source TEXT,
  brand_detected TEXT,
  screen_time_seconds NUMERIC(6,2),
  confidence_score NUMERIC(5,2),
  estimated_emv NUMERIC(12,2),
  detected_at TIMESTAMPTZ DEFAULT NOW()
);
```

---

## 5. Pipeline API Principal

### `POST /api/matchmake`
1. Primește `brand_url`, `goal`, `budget` și `venue_preference`.
2. Extrage atributele brandului în format JSON structurat și generează vectorul de embedding.
3. Interoghează `talents` și `venues` folosind distanța cosinus (`<=>` în `pgvector`), aplică algoritmul de deduplicare a audienței și returnează Top 3 pachete complete.

### `POST /api/analyze-video`
1. Extrage cadre la `1 FPS` cu `FFmpeg` dintr-un clip de festival sau social media.
2. Detectează logo-urile sponsorilor și secundele de expunere.
3. Calculează `EMV = (Views / 1000) * Base_CPM * (1 + Exposure_Seconds / 10)` și actualizează dashboard-ul prin WebSockets.
