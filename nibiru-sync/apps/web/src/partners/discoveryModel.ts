import { portraits } from './portraits'

export type TargetKind = 'brand' | 'artist' | 'creator'
export type Brief = {
  title: string
  category: string
  city: string
  audience: string
  goal: string
  contribution: string
  targetKind: TargetKind
  genre: string
  genres: string[]
  artistType: string
  eventDate: string
  budgetEur: string
}
export type Evidence = { title: string; url: string; detail: string }
export type Portrait = {
  url: string
  credit: string
  creditUrl: string
  logo?: boolean
  commons?: { title: string; artist: string; license: string; licenseUrl: string }
}
export type Partner = {
  catalogKey?: string
  live?: true
  id: string
  fit: number | null
  risk: number | null
  costEur: number | null
  pros: string[]
  cons: string[]
  contactUrl: string
  portrait?: Portrait
  name: string
  category: string
  website: string
  rationale: string
  activation: string
  concern?: string
  evidence: Evidence[]
}
export type Discovery = { exhausted?: boolean; partners: Partner[]; skipped?: Partner[]; reserve: Partner[]; hasMore: boolean; mode: 'live' | 'web' | 'catalog'; notice: string }

export const blankBrief: Brief = {
  title: '', category: '', city: '', audience: '', goal: '', contribution: '', targetKind: 'brand', genre: '', genres: [], artistType: '', eventDate: '', budgetEur: '',
}

export const categories = ['Muzică și festivaluri', 'Sport și fitness', 'Business și tehnologie', 'Food & lifestyle', 'Cultură și comunitate']
export const goals = ['Expunere', 'Clienți noi', 'Finanțare', 'Produse și servicii']

export function secureUrl(value: unknown): string {
  if (typeof value !== 'string') return ''
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : ''
  } catch {
    return ''
  }
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function displayText(value: unknown, limit = 450): string {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

// The live endpoint resolves Wikidata P18/P154 and validates Commons licensing.
// Treat its payload as untrusted: a file, thumbnail and license must agree before
// the browser may contact the single allowlisted image host. Never render HTML.
export function commonsPortrait(raw: unknown, kind: unknown): Portrait | undefined {
  const { title, artist, thumbnailUrl, sourceUrl, license, licenseUrl } = object(raw)
  if (typeof title !== 'string' || typeof artist !== 'string' || typeof thumbnailUrl !== 'string'
      || typeof sourceUrl !== 'string' || typeof license !== 'string' || typeof licenseUrl !== 'string') return
  if (!title.trim() || !artist.trim() || title.length > 300 || artist.length > 300
      || /[<>\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(title + artist)
      || /[/\\?#%]/.test(title) || !/\.(jpe?g|png|webp|svg)$/i.test(title)) return
  const by = /^CC BY(-SA)? (2\.0|2\.5|3\.0|4\.0)$/.exec(license)
  const canonical = license === 'CC0 1.0' ? 'https://creativecommons.org/publicdomain/zero/1.0/'
    : by ? 'https://creativecommons.org/licenses/by' + (by[1] ? '-sa' : '') + '/' + by[2] + '/' : ''
  if (!canonical || licenseUrl !== canonical) return

  const thumb = /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/[a-f0-9]\/[a-f0-9]{2}\/([^/?#\\]+)\/([1-9]\d{2,3})px-([^/?#\\]+)$/.exec(thumbnailUrl)
  const file = /^https:\/\/commons\.wikimedia\.org\/wiki\/File:([^/?#\\]+)$/.exec(sourceUrl)
  if (!thumb || !file || Number(thumb[2]) < 120 || Number(thumb[2]) > 1280) return
  const name = title.replaceAll(' ', '_')
  try {
    const decode = (segment: string) => decodeURIComponent(segment).replaceAll(' ', '_')
    if (decode(thumb[1]) !== name || decode(file[1]) !== name
        || decode(thumb[3]) !== name + (/\.svg$/i.test(name) ? '.png' : '')) return
  } catch { return }
  return {
    url: thumbnailUrl, logo: kind === 'brand', credit: artist + ' · ' + license, creditUrl: sourceUrl,
    commons: { title, artist, license, licenseUrl },
  }
}

function score(value: unknown) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100 ? value : null
}

function reasons(value: unknown) {
  return Array.isArray(value) ? value.map(item => displayText(item, 260)).filter(Boolean).slice(0, 7) : []
}

function nameKey(name: string) {
  return name.normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ')
}

export function asDiscovery(value: unknown, exclude: Partner[] = []): Discovery {
  const data = object(value)
  if (!Array.isArray(data.partners) || (data.mode !== 'live' && data.mode !== 'web' && data.mode !== 'catalog')) {
    throw new Error('Invalid discovery response')
  }
  const live = data.mode === 'live'
  const partners: Partner[] = []
  const names = new Set(exclude.map(partner => nameKey(partner.name)))
  const ids = new Set(exclude.map(partner => partner.id).filter(Boolean))
  const reserve = Array.isArray(data.reserve) ? data.reserve : []
  for (const raw of [...data.partners, ...reserve]) {
    const row = object(raw)
    const id = displayText(row.id, 120)
    if (live && !/^wd-Q[1-9]\d{0,11}$/.test(id)) continue
    const name = displayText(row.name, 120)
    const rationale = displayText(row.rationale)
    const activation = displayText(row.activation)
    const evidence = Array.isArray(row.evidence) ? row.evidence.flatMap((source): Evidence[] => {
      const item = object(source)
      const title = displayText(item.title, 160)
      const url = secureUrl(item.url)
      if (live && url !== 'https://www.wikidata.org/wiki/' + id.slice(3)) return []
      return title && url ? [{ title, url, detail: displayText(item.detail) }] : []
    }).slice(0, 4) : []
    const key = nameKey(name)
    if (!key || ids.has(id) || names.has(key) || !rationale || !activation || !evidence.length) continue
    names.add(key)
    if (id) ids.add(id)
    const portraitId = live ? displayText(row.portraitId, 120) : data.mode === 'catalog' ? id : ''
    partners.push({
      ...(live ? { live: true } as const : {}),
      ...(data.mode === 'catalog' && id ? { catalogKey: id } : {}),
      id, fit: live ? null : score(row.fit), risk: live ? null : score(row.risk),
      pros: reasons(row.pros), cons: reasons(row.cons),
      contactUrl: secureUrl(row.contactUrl),
      portrait: Object.hasOwn(portraits, portraitId) ? portraits[portraitId]
        : live ? commonsPortrait(row.media, row.targetKind) : undefined,
      costEur: !live && typeof row.costEur === 'number' && Number.isFinite(row.costEur) && row.costEur >= 0 ? row.costEur : null,
      name, category: displayText(row.category, 100), website: secureUrl(row.website),
      rationale, activation, concern: displayText(row.concern ?? row.risk, 260), evidence,
    })
  }
  return { partners: partners.slice(0, 5), reserve: partners.slice(5, live ? 8 : undefined), hasMore: !live && data.hasMore === true, mode: data.mode, notice: displayText(data.notice) }
}

export function routeFromHash(hash: string) {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const entries = Array.from(params.entries())
  if (entries.length !== 1 || !['offer', 'manage'].includes(entries[0][0])) return null
  return { name: entries[0][0], token: entries[0][1] }
}

export const artistTypes = [
  { value: '', label: 'Orice tip' }, { value: 'solo', label: 'Artist solo' },
  { value: 'band', label: 'Trupă' }, { value: 'dj', label: 'DJ' }, { value: 'comedian', label: 'Comediant' },
]
const artistGenres = [
  'Trap', 'Hip-hop', 'Rap', 'Pop', 'Dance', 'Folclor', 'Stand-up', 'Rock', 'Electronică', 'Jazz', 'R&B',
  'House', 'Techno', 'Indie', 'Reggaeton', 'Afrobeat', 'Metal', 'Drum and bass', 'Reggae', 'Latin',
  'Muzică clasică', 'Funk', 'Soul', 'Disco', 'K-pop', 'Country', 'Blues', 'Punk', 'Manele',
  'Muzică populară', 'Dubstep', 'Alternative',
]
export const interestsByKind: Record<TargetKind, string[]> = {
  brand: [
    'Hidratare', 'Băuturi', 'Retail alimentar', 'Telecom', 'Plăți', 'Servicii financiare',
    'Tehnologie', 'Echipament sportiv', 'Transport și turism', 'Gastronomie', 'Fitness', 'Alergare', 'Antreprenoriat',
  ],
  creator: ['Video', 'Lifestyle', 'Gaming', 'Gastronomie', 'Fitness', 'Cultură', 'Tehnologie', 'Alergare', 'Stand-up'],
  artist: artistGenres,
}
const genres = Object.values(interestsByKind).flat()
export const maxGenres = 8

export function genreKey(text: string) {
  return nameKey(text).replace(/[-\s]/g, '')
}

export function mergedGenres(chosen: string[], typed: string) {
  const values = new Map<string, string>()
  for (const word of [...chosen, ...typed.split(/[,;/]/)]) {
    const value = word.trim().replace(/\s+/g, ' ').slice(0, 60)
    const key = genreKey(value)
    if (key && !values.has(key)) values.set(key, genres.find(g => genreKey(g) === key) ?? value)
  }
  return [...values.values()]
}

export function tidyBrief(brief: Brief): Brief {
  return {
    genre: '',
    genres: mergedGenres(brief.genres, brief.genre),
    artistType: brief.targetKind === 'artist' && artistTypes.some(type => type.value === brief.artistType) ? brief.artistType : '',
    eventDate: brief.eventDate.trim(),
    budgetEur: brief.budgetEur.trim(),
    title: brief.title.trim(),
    category: brief.category.trim(),
    city: brief.city.trim(),
    audience: brief.audience.trim(),
    goal: brief.goal.trim(),
    contribution: brief.contribution.trim(),
    targetKind: brief.targetKind === 'artist' || brief.targetKind === 'creator' ? brief.targetKind : 'brand',
  }
}

// Keep the old API placeholder on the wire, never in the editor or invitation.
export function submittedBrief(brief: Brief, fallback = 'Eveniment fără nume'): Brief {
  const clean = tidyBrief(brief)
  return { ...clean, title: clean.title || fallback }
}

export function briefPayload(brief: Brief) {
  const clean = submittedBrief(brief)
  return { ...clean, genre: clean.genres[0] ?? '', eventDate: clean.eventDate || null, budgetEur: clean.budgetEur ? Number(clean.budgetEur) : null }
}

// No budget, date or private notes are needed to identify public entities.
// The title is used only by the first-party API to exclude the organizer.
export const liveMarkets = {
  RO: 'România',
  GB: 'Regatul Unit',
  US: 'Statele Unite',
  FR: 'Franța',
  DE: 'Germania',
  NL: 'Țările de Jos',
  ES: 'Spania',
  IT: 'Italia',
  BE: 'Belgia',
} as const
export type LiveMarket = keyof typeof liveMarkets
export const defaultLiveMarket: LiveMarket = 'RO'

export function isLiveMarket(value: unknown): value is LiveMarket {
  return typeof value === 'string' && Object.hasOwn(liveMarkets, value)
}

export function livePayload(brief: Brief, market: unknown = defaultLiveMarket) {
  if (!isLiveMarket(market)) throw new Error('Unsupported live market')
  const { title, category, goal, city, targetKind, genre, genres, artistType } = briefPayload(brief)
  return { title, category, goal, city, targetKind, genre, genres, artistType, market, webResearch: true }
}

export function skipPartner(discovery: Discovery, index: number, refill?: Discovery): Discovery {
  if (!discovery.partners[index]) return discovery
  const partners = discovery.partners.slice()
  const [next, ...reserve] = refill ? [...refill.partners, ...refill.reserve] : discovery.reserve
  if (next) partners[index] = next
  else partners.splice(index, 1)
  return { ...discovery, partners, reserve, skipped: [...(discovery.skipped ?? []), discovery.partners[index]], hasMore: refill ? Boolean(next && refill.hasMore) : discovery.hasMore }
}

// Suggestions only. Never copy a negotiation note, internal budget, or audience into outreach.
const sponsorshipIdeas: Record<string, string> = {
  'Apă și hidratare': 'un punct de hidratare pentru participanți, cu distribuția apei organizată împreună',
  'Retail alimentar': 'o zonă de degustare unde participanții pot descoperi produsele voastre',
  'Telecom și tehnologie': 'o zonă de conectivitate unde participanții pot testa tehnologia voastră',
  'Plăți': 'o campanie dedicată plăților fără numerar',
  'Servicii financiare': 'o experiență interactivă pentru participanți, cu un spațiu dedicat brandului vostru',
  'Echipament sportiv': 'un stand unde participanții pot testa echipamente sportive',
  'Retail sportiv': 'un cod de reducere la echipament pentru participanți',
  'Transport și turism': 'o ofertă pentru participanții care călătoresc din alte orașe',
  'Servicii pentru afaceri': 'un atelier pentru antreprenori și întâlniri individuale cu fondatorii',
  'Accelerare și comunitate de business': 'o sesiune de feedback pentru fondatori',
}

export function eventLabel(brief: Brief) {
  return [brief.title, brief.city, brief.eventDate.split('-').reverse().join('.')].filter(Boolean).join(' · ')
}

export function invitation(brief: Brief, partner: Partner) {
  const idea = sponsorshipIdeas[partner.category] ?? 'o campanie comună pentru promovarea brandului vostru'
  const details = eventLabel(brief)
  const proposal = brief.targetKind === 'brand'
    ? `Vă propunem ${idea}. Cu cine putem discuta despre contribuția fiecărei echipe și promovarea parteneriatului?`
    : brief.targetKind === 'creator'
      ? 'Ne-ar plăcea să realizăm împreună un material despre proiect. Ne puteți spune ce format ați propune, care ar fi onorariul și unde am putea publica materialul?'
      : `Ne-ar plăcea să includem în program ${brief.artistType === 'dj' ? 'un set DJ' : brief.artistType === 'comedian' ? 'un moment de stand-up' : 'o apariție live'}. Ne puteți confirma disponibilitatea, onorariul și cerințele tehnice?`
  return `Bună, echipa ${partner.name}!\n\nNe-ar interesa o colaborare${details ? ':\n' + details : '.'}\n\n${proposal}\n\nMulțumim${brief.title ? ',\nEchipa ' + brief.title : '!'}`
}

// Only draft from public project details, never internal budget, audience or notes.
export function englishInvitation(brief: Brief, partner: Partner) {
  const details = eventLabel(brief)
  const request = brief.targetKind === 'brand'
    ? 'Could we discuss a brand activation and what each team would contribute?'
    : brief.targetKind === 'creator'
      ? 'Could you suggest a content format, your fee and the channels where we could publish it?'
      : 'Could you confirm your availability, fee and technical requirements for a live performance?'
  return `Hello ${partner.name} team,\n\nWe’d like to work with you${details ? ':\n' + details : '.'}\n\n${request}\n\nThank you${brief.title ? ',\nThe team behind ' + brief.title : '!'}`
}
