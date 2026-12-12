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
export type Partner = {
  id: string
  fit: number | null
  risk: number | null
  costEur: number | null
  pros: string[]
  cons: string[]
  contactUrl: string
  portrait?: { url: string; credit: string; creditUrl: string }
  name: string
  category: string
  website: string
  rationale: string
  activation: string
  concern?: string
  evidence: Evidence[]
}
export type Discovery = { partners: Partner[]; skipped?: Partner[]; reserve: Partner[]; hasMore: boolean; mode: 'web' | 'catalog'; notice: string }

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
  if (!Array.isArray(data.partners) || !['web', 'catalog'].includes(String(data.mode))) {
    throw new Error('Invalid discovery response')
  }
  const partners: Partner[] = []
  const names = new Set(exclude.map(partner => nameKey(partner.name)))
  const ids = new Set(exclude.map(partner => partner.id).filter(Boolean))
  const reserve = Array.isArray(data.reserve) ? data.reserve : []
  for (const raw of [...data.partners, ...reserve]) {
    const row = object(raw)
    const id = displayText(row.id, 120)
    const name = displayText(row.name, 120)
    const rationale = displayText(row.rationale)
    const activation = displayText(row.activation)
    const evidence = Array.isArray(row.evidence) ? row.evidence.flatMap((source): Evidence[] => {
      const item = object(source)
      const title = displayText(item.title, 160)
      const url = secureUrl(item.url)
      return title && url ? [{ title, url, detail: displayText(item.detail) }] : []
    }).slice(0, 4) : []
    const key = nameKey(name)
    if (!key || ids.has(id) || names.has(key) || !rationale || !activation || !evidence.length) continue
    names.add(key)
    if (id) ids.add(id)
    partners.push({
      id, fit: score(row.fit), risk: score(row.risk),
      pros: reasons(row.pros), cons: reasons(row.cons),
      contactUrl: secureUrl(row.contactUrl), portrait: data.mode === 'catalog' && Object.hasOwn(portraits, id) ? portraits[id] : undefined,
      costEur: typeof row.costEur === 'number' && Number.isFinite(row.costEur) && row.costEur >= 0 ? row.costEur : null,
      name, category: displayText(row.category, 100), website: secureUrl(row.website),
      rationale, activation, concern: displayText(row.concern ?? row.risk, 260), evidence,
    })
  }
  return { partners: partners.slice(0, 5), reserve: partners.slice(5), hasMore: data.hasMore === true, mode: data.mode === 'web' ? 'web' : 'catalog', notice: displayText(data.notice) }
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
export const genres = [
  'Trap', 'Hip-hop', 'Rap', 'Pop', 'Dance', 'Folclor', 'Stand-up', 'Fitness', 'Gaming', 'Gastronomie',
  'Tehnologie', 'Cultură', 'Alergare', 'Video', 'Lifestyle', 'Rock', 'Electronică', 'Jazz', 'R&B',
  'House', 'Techno', 'Indie', 'Reggaeton', 'Afrobeat', 'Metal', 'Drum and bass', 'Reggae', 'Latin',
  'Muzică clasică', 'Funk', 'Soul', 'Disco', 'K-pop', 'Country', 'Blues', 'Punk', 'Manele',
  'Muzică populară', 'Dubstep', 'Alternative',
]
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

export function briefPayload(brief: Brief) {
  const clean = tidyBrief(brief)
  return { ...clean, genre: clean.genres[0] ?? '', eventDate: clean.eventDate || null, budgetEur: clean.budgetEur ? Number(clean.budgetEur) : null }
}

export function skipPartner(discovery: Discovery, index: number, refill?: Discovery): Discovery {
  if (!discovery.partners[index]) return discovery
  const partners = discovery.partners.slice()
  const [next, ...reserve] = refill ? [...refill.partners, ...refill.reserve] : discovery.reserve
  if (next) partners[index] = next
  else partners.splice(index, 1)
  return { ...discovery, partners, reserve, skipped: [...(discovery.skipped ?? []), discovery.partners[index]], hasMore: refill ? Boolean(next && refill.hasMore) : discovery.hasMore }
}

export function invitation(brief: Brief, partner: Partner) {
  const event = [brief.title, brief.city, brief.eventDate.split('-').reverse().join('.')].filter(Boolean).join(' · ')
  const ask = brief.targetKind === 'brand' ? 'un parteneriat' : brief.targetKind === 'creator' ? 'o colaborare de conținut' : 'o apariție în program'
  const details = brief.targetKind === 'brand' ? 'Ce formate de colaborare aveți în vedere?' : 'Ne puteți confirma disponibilitatea, tariful și condițiile?'
  return `Bună, echipa ${partner.name}!\n\nOrganizăm ${event} și am vrea să discutăm despre ${ask}. Ne-a atras atenția „${partner.evidence[0].title}”.\n\n${details} Putem stabili o discuție scurtă?\n\nMulțumim,\nEchipa ${brief.title}`
}
