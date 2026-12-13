import { requestSignal } from '../requestSignal'
export type Language = 'ro' | 'en'
export type MemberRole = 'artist' | 'brand' | 'creator'
export type Pair = [ro: string, en: string]
export const pick = (language: Language, pair: Pair) => pair[language === 'ro' ? 0 : 1]
export const roles: Record<MemberRole, Pair> = { artist: ['Artist', 'Artist'], brand: ['Brand', 'Brand'], creator: ['Creator', 'Creator'] }
export const categories: Pair[] = [
  ['Muzică și festivaluri', 'Music and festivals'],
  ['Sport și fitness', 'Sports and fitness'],
  ['Business și tehnologie', 'Business and technology'],
  ['Food & lifestyle', 'Food & lifestyle'],
  ['Cultură și comunitate', 'Culture and community'],
]
export const goals: Pair[] = [['Expunere', 'Awareness'], ['Clienți noi', 'New customers'], ['Finanțare', 'Funding'], ['Produse și servicii', 'Products and services']]
export type ListingDraft = { name: string; role: MemberRole; service?: string; feeCents?: number | null; portfolio?: string }
export type Member = ListingDraft & { partnerId: string; revision: string }
export type Directory = { viewer: string; member: Member | null }
export type PrivateProfile = { name: string; role: MemberRole | 'festival'; category: string; goal: string }
export type ProfileData = { viewer: string; revision: string | null; profile: (PrivateProfile & { details?: Record<string, string> }) | null }
export function parseFee(input: string): number | null | undefined {
  const clean = input.trim()
  if (!clean) return null
  if (!/^\d{1,9}([,.]\d{1,2})?$/.test(clean)) return undefined
  const [whole, fraction = ''] = clean.replace(',', '.').split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return cents <= 1_000_000_000 ? cents : undefined
}
export const feeLabel = (language: Language, fee?: number | null) => fee == null
  ? pick(language, ['Tarif la cerere', 'Quote on request'])
  : (fee / 100).toLocaleString(language === 'ro' ? 'ro-RO' : 'en-IE', { style: 'currency', currency: 'EUR', minimumFractionDigits: fee % 100 ? 2 : 0 })
export const normalize = (value: string) => value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').trim()
export async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/v1/partners/' + path, {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', referrerPolicy: 'same-origin', signal: signal ?? requestSignal(10000),
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}
export type Precedent = {
  id: string; name: string; role: MemberRole | 'festival'; category: Pair; why: Pair; check: Pair
  source: string; city?: string; image?: string; credit?: string; creditUrl?: string
}
export const precedents: Precedent[] = [
  {
    id: 'byron', name: 'byron', role: 'artist', category: ['Trupă · rock alternativ', 'Band · Alternative rock'],
    why: ['Overground documentează concerte de festival și producții cu orchestră.', 'Overground documents festival sets and shows with orchestral production.'],
    check: ['Confirmă formatul disponibil, echipamentul și timpul pentru proba de sunet.', 'Confirm the available line-up, equipment, and time for soundcheck.'],
    source: 'https://overground.ro/roster/byron/', image: 'artist-byron.jpg',
    credit: 'Moonshine26 · CC BY-SA 3.0', creditUrl: 'https://commons.wikimedia.org/wiki/File:Byron_-_Sarajevo_254.jpg',
  }, {
    id: 'dj-project', name: 'DJ Project', role: 'artist', category: ['Duo de DJ · dance', 'DJ duo · Dance'],
    why: ['Agenția descrie duo-ul și colaborările sale cu mai mulți soliști.', 'The agency describes the duo and its collaborations with multiple vocalists.'],
    check: ['Cere oferta pentru formula exactă de pe scenă. Confirmă vocile invitate.', 'Ask for a quote for the specific line-up. Confirm any guest vocalists.'],
    source: 'https://globaltalentunited.com/talents/dj-project/', image: 'artist-dj-project.jpg',
    credit: 'ataraxis · CC BY 2.0', creditUrl: 'https://commons.wikimedia.org/wiki/File:Band_DJ_Project_in_concert.jpg',
  }, {
    id: 'mega-image', name: 'Mega Image', role: 'brand', category: ['Retail alimentar', 'Grocery retail'],
    why: ['Regulamentul Jazz in the Park documentează acces la festival și o experiență de gătit la Cluj-Napoca.', 'The Jazz in the Park rules document festival invitations and a cooking experience in Cluj-Napoca.'],
    check: ['Confirmă orașul, canalul potrivit și dacă mai există interes pentru acest format.', 'Confirm location, the right contact channel and current interest in the format.'],
    source: 'https://static.mega-image.ro/site/binaries/content/assets/pdf/mega-image-romania-ro/regulamente/regulament_jip.pdf',
    image: 'brand-mega-image.jpg', credit: 'DimiTalen · CC0 1.0',
    creditUrl: 'https://commons.wikimedia.org/wiki/File:Mega_Image_supermarket,_Bulevardul_Regina_Maria,_Bucharest,_2017.jpg',
  }, {
    id: 'carrefour', name: 'Carrefour România', role: 'brand', category: ['Retail alimentar', 'Grocery retail'],
    why: ['Programul Act for Good prezintă ateliere și experiențe culinare.', 'The Act for Good programme documents workshops and culinary experiences.'],
    check: ['Nu presupune că programul acceptă propuneri externe. Cere condițiile înainte de ofertă.', 'Don’t assume the programme accepts third-party proposals. Ask about the terms before pitching.'],
    source: 'https://carrefour.ro/corporate/actforgood/experiente', image: 'brand-carrefour-romania.jpg',
    credit: 'GD137NB · CC BY 4.0', creditUrl: 'https://commons.wikimedia.org/wiki/File:Carrefour-Market-Petro%C8%99ani.jpg',
  },
]
