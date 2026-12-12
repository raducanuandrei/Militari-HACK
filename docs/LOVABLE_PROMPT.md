# Prompt pentru Lovable

**Împărțirea muncii, ca să nu ne călcăm pe picioare:**
- **Repo-ul Militari-HACK** (`apps/web`) e aplicația internă a echipei de parteneriate: Brief, Compară + Wind Tunnel, Propunere. Lovable **nu** se conectează la acest repo.
- **Lovable** face un proiect separat, cu GitHub-ul lui propriu. Construiește doar **ce vede brandul**: landing-ul pentru pitch și pagina de propunere pe care brandul o primește. Datele intră dintr-un fișier `proposal.json` exportat de Deal Room (schema e mai jos). Altă legătură nu există.
- Lovable intră în `docs/AI_USAGE.md` (art. 5.2).

Copiază blocul de mai jos în Lovable:

```text
Build a standalone React + TypeScript + Tailwind + shadcn/ui web app called "Deal Room · Brand View". It is the brand-facing side of a B2B tool used by a music label's brand-partnerships team. This is a hackathon prototype: ALL data is fictional and must be visibly labeled "[DATE DEMO FICTIVE]". No backend, no auth, no database, no payments, no emails, nothing is ever sent automatically. All UI copy in Romanian.

## Pages (only these two)

1. "/" — Landing for a 4-minute live pitch. Hero with the headline "Răspunde la un brief de brand în câteva minute." and subline "Momente cu artiști și creatori, cu drepturi, exclusivitate și CNA verificate înainte de semnare." Then a 3-step strip: "1. Brief-ul brandului" → "2. Momente verificate" → "3. Propunere + teaser". Then a short "De ce" section with three facts, each with its source as a small link: "Piața de influencer marketing din România: 121 mil. € în 2026" (source: Revista Biz / MOCAPP × HypeAuditor), "Drepturile de utilizare sunt cea mai frecventă fricțiune în deal-urile cu creatori: 61%" (source: IAB, via Influencers Time — label it "indicativ"), "Decizia CNA 116/2026 în vigoare din 27.09.2026" (source: Financiarul). One primary CTA "Vezi o propunere demo" that opens page 2 with the built-in sample.

2. "/proposal" — Read-only proposal page the brand receives. It renders a proposal from JSON: a file picker "Încarcă proposal.json" plus a built-in sample (use the sample below). Sections: header (brand name, moment title, talent, event, city, date), price breakdown table (base, rights add-on, exclusivity, total in EUR, Romanian number format "4.500 €"), rights window, exclusivity clause, disclosure block (always shows the label "Publicitate"; if cnaInScope is true show the cnaMessage as a calm notice, not an error), the editable-in-source text sections rendered as readable paragraphs, and a 9:16 teaser area: if teaser.status is "ready" play mp4Url in a 9:16 video player; if "spec" show a 9:16 placeholder card with hookText and durationSec and the text "Teaser în lucru — specificație"; if "none" hide it. Footer: "Nimic din această pagină nu a fost trimis automat." Add a "Printează / salvează PDF" button using window.print with clean print CSS.

## Data contract (do not change field names)

type Proposal = {
  label: "[DATE DEMO FICTIVE]";
  createdAt: string; // ISO
  brand: { name: string; category: string };
  moment: { title: string; talent: string; eventName: string; city: string; date: string; format: string };
  price: { baseEur: number; rightsTier: "organic"|"paid30"|"paid90"|"perpetual"; rightsLabel: string; rightsEur: number; exclusivityEur: number; totalEur: number };
  exclusivity: { enabled: boolean; category: string };
  disclosure: { adLabel: "Publicitate"; cnaInScope: boolean; cnaNotified: boolean; cnaMessage: string };
  sections: { title: string; body: string }[];
  teaser: { status: "ready"|"spec"|"none"; mp4Url?: string; hookText: string; durationSec: number };
};

Validate the uploaded JSON against this shape (zod) and show a clear Romanian error that says which field is wrong, without crashing.

Sample (fictional): brand "Nordic Spark" (category "Băuturi funcționale"), moment "Opening set + bar sampling", talent "Vlad Noir", event "Nocturne Sessions", city "București", date "2027-03-20", format "Zonă de sampling"; price base 3000, rightsTier "paid90", rightsLabel "paid ads 90 de zile", rightsEur 1050, exclusivityEur 450, totalEur 4500; exclusivity enabled on "Băuturi funcționale"; disclosure cnaInScope false, cnaMessage "Conținutul se marchează „Publicitate”."; sections: "Rezumat", "Exclusivitate", "Drepturi de utilizare", "Livrabile și dovezi" with 2–3 sentences each; teaser status "spec", hookText "Primul drop al nopții, cu energie din doza ta", durationSec 15.

## Visual design (mandatory palette, dark only)

Colors as CSS variables / Tailwind theme tokens:
--bg #040308 (app background), --surface #25034E (cards, panels), --violet #7303EF (primary violet: active surfaces, secondary filled buttons), --violet-bright #8C0DFC (hero gradient, hover, focus ring), --acid #2FFE00 (ONLY the single primary CTA per screen and the confirmed state), --sky #78B3CF (hero reflection, links), --text #F4F1FF, --text-muted #B8B0D6.
Rules:
- The violet→violet-bright gradient and the sky reflection appear ONLY in the landing hero. Everything else sits on --bg and --surface.
- Exactly one acid-green button per screen; text on green is #040308.
- Never use the violets as text on the dark background (contrast too low). White text on violet fills is fine.
- Body text at least 16px, line-height 1.5; system font stack (-apple-system, "SF Pro Text", "Segoe UI", Roboto, sans-serif). No thin weights.
- Every interactive target at least 44×44px; visible 3px focus ring in --violet-bright; full keyboard use.
- Status is never color-only: always icon + text.
- Respect prefers-reduced-motion. Motion short (150–300ms), no parallax, no glow, no heavy shadows, no glassmorphism on content.
- Responsive from 360px to 1440px; the proposal page reads like a clean document (max-width ~760px).

## UX laws to follow

Jakob (familiar document + landing patterns), Hick (one primary action per screen), Fitts (large targets), Von Restorff (only the primary CTA is green), Proximity/Common Region (group price items in one card), Peak-End (the proposal page ends with a calm confirmation "Propunerea e gata de discutat."), Tesler (the brand never has to fill anything in).

## Do NOT

- Do not use real artists, real festivals, real brands, real logos or copyrighted music/video.
- Do not add login, CRM, payments, e-signature, chat or email sending.
- Do not invent statistics beyond the three facts above.
```

## După ce e gata în Lovable

1. Deal Room va avea butonul „Exportă proposal.json” pe ecranul Propunere, cu exact schema de mai sus.
2. În demo: exportăm din Deal Room → încărcăm în Brand View → arătăm ce vede brandul.
