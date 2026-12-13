import type { GroundedReport } from './groundedCards'
import type { DemoIdentity } from './demoData'
import { portraits } from './portraits'

export type TargetKind = 'brand' | 'artist' | 'creator'
export type Evidence = { title: string; url: string; detail: string }
export type Portrait = {
  url: string
  credit: string
  creditUrl: string
  logo?: boolean
  commons?: { title: string; artist: string; license: string; licenseUrl: string }
}
export type Partner = {
  demo?: DemoIdentity
  grounded?: GroundedReport
  catalogKey?: string
  live?: true
  id: string
  fit: number | null
  risk: number | null
  costEur: number | null
  pros: string[]
  cons: string[]
  contactUrl: string
  approvedCollaborationEmail?: string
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
      ...(data.mode === 'catalog' && id ? {
        catalogKey: id,
        approvedCollaborationEmail: typeof row.approvedCollaborationEmail === 'string' ? row.approvedCollaborationEmail : undefined,
      } : {}),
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
