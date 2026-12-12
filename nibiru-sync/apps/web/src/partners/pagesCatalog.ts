import { projectAsset } from './previewMode'
import type { briefPayload } from './discoveryModel'

type CatalogRow = {
  name: string
  vertical: string
  website: string
  niches: string[]
  cities: string[]
  signals: string[]
  goals: string[]
  channels: string[]
  source_title: string
  source_url: string
  source_summary: string
  activation: string
  target_kind: string
  artist_type: string
  contact: string
}

type Catalog = {
  version: 1
  rows: CatalogRow[]
  NICHES: Record<string, string>
  GOALS: Record<string, string>
  BRAND_SECTORS: Record<string, string[]>
  PUBLIC_GOALS: Record<string, string>
  GENRE_ALIASES: Record<string, string>
}

export type CatalogBrief = ReturnType<typeof briefPayload> & { excludeNames?: string[]; excludeIds?: string[] }

function normalize(value: string) {
  return value.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, ' ').trim()
}

function get<T>(data: Record<string, T>, key: string): T | undefined {
  return Object.hasOwn(data, key) ? data[key] : undefined
}

export function matchCatalog(brief: CatalogBrief, catalog: Catalog) {
  const { rows, NICHES, GOALS, BRAND_SECTORS, PUBLIC_GOALS, GENRE_ALIASES } = catalog
  const niche = get(NICHES, normalize(brief.category))
  const goal = get(GOALS, normalize(brief.goal))
  const city = normalize(brief.city)
  const title = ' ' + normalize(brief.title) + ' '
  const crowd = new Set(normalize(brief.title + ' ' + brief.audience).split(' '))
  const contributions = new Set(normalize(brief.contribution).split(' '))
  const used = new Set([...(brief.excludeIds ?? []), ...(brief.excludeNames ?? [])].map(normalize))
  const interests = new Map(brief.genres.map(label => {
    const key = normalize(label)
    return [brief.targetKind !== 'brand' ? get(GENRE_ALIASES, key) ?? key : key, label] as const
  }))

  const ranked = !niche ? [] : rows.flatMap(row => {
    const name = normalize(row.name)
    const id = row.target_kind + '-' + name.replace(/ /g, '-')
    const key = normalize(id)
    if (row.target_kind !== brief.targetKind || !row.niches.includes(niche)
      || !name || used.has(name) || used.has(key) || title.includes(' ' + name + ' ')
      || (brief.targetKind === 'artist' && brief.artistType && brief.artistType !== row.artist_type)
      || (row.name === 'Selly' && title.includes(' beach please '))) return []
    const audience = row.signals.filter(word => crowd.has(word)).sort()
    const channels = row.channels.filter(word => contributions.has(word)).sort()
    const tags = new Set([...row.signals, ...normalize(row.vertical).split(' ')])
    const sectors = new Set((get(BRAND_SECTORS, row.name) ?? []).map(normalize))
    const matched = [...interests].filter(([key]) => brief.targetKind === 'brand'
      ? sectors.has(key) : key.split(' ').every(word => tags.has(word))).map(([,label]) => label)
    if (brief.targetKind === 'brand' && interests.size && !matched.length) return []
    if (row.name === 'Ovvy' && !audience.length && !matched.length) return []
    used.add(name)
    used.add(key)
    let fit = 30
    let risk = 40
    const pros = [row.source_title]
    const cons: string[] = []
    if (matched.length) {
      fit += 20
      pros.push((brief.targetKind === 'brand' ? 'Interes comun: ' : 'Gen sau format comun: ') + matched.join(', ') + '.')
    } else if (brief.targetKind !== 'brand' && interests.size) {
      risk += 15
      cons.push('Preferințele alese nu sunt documentate în acest profil.')
    }
    if (city && row.cities.includes(city)) {
      fit += 15
      pros.push('Precedent în orașul ales.')
    } else if (city) {
      risk += 10
      cons.push('Nu avem un precedent local pentru orașul ales.')
    }
    if (goal && row.goals.includes(goal)) {
      fit += 10
      pros.push('Merită explorat pentru ' + get(PUBLIC_GOALS, goal) + '. Condițiile se confirmă direct.')
    } else if (brief.goal) {
      risk += 10
      cons.push('Confirmă dacă obiectivul tău intră în tipul de colaborări acceptat.')
    }
    if (audience.length) {
      fit += Math.min(audience.length * 5, 15)
      pros.push('Teme comune cu evenimentul: ' + audience.slice(0, 3).join(', ') + '.')
    } else if (brief.audience) {
      risk += 10
      cons.push('Nu avem informații despre suprapunerea publicului.')
    }
    if (channels.length) {
      fit += Math.min(channels.length * 5, 10)
      pros.push('Ai o contribuție relevantă: ' + channels.slice(0, 2).join(', ') + '.')
    }
    if (!row.contact) {
      risk += 15
      cons.push('Canalul de colaborare trebuie confirmat.')
    }
    const year = row.source_title.match(/\b20[0-9]{2}\b/)?.[0]
    if (!cons.length && year) cons.push('Precedent din ' + year + '; cere condițiile actuale.')
    const date = brief.eventDate ? ' pentru ' + brief.eventDate.split('-').reverse().join('.') : ''
    cons.push('Disponibilitate neconfirmată' + date + '.',
      brief.budgetEur === null ? 'Costul nu este confirmat.' :
        'Încadrarea în bugetul de ' + brief.budgetEur.toLocaleString('ro-RO') + ' € nu este confirmată.')
    return [{
      id, name: row.name, category: row.vertical, targetKind: row.target_kind, artistType: row.artist_type,
      website: row.website, contactUrl: row.contact, fit, risk, pros, cons, costEur: null,
      activation: row.activation, rationale: [row.source_summary, ...pros.slice(1)].join(' '),
      evidence: [{ title: row.source_title, url: row.source_url, detail: row.source_summary }],
    }]
  })
  const exact = (category: string) => interests.has(normalize(category.split('·')[1] ?? '')) ? 1 : 0
  ranked.sort((a, b) => b.fit - a.fit || a.risk - b.risk || exact(b.category) - exact(a.category) ||
    (a.name.toLowerCase() < b.name.toLowerCase() ? -1 : a.name.toLowerCase() > b.name.toLowerCase() ? 1 : 0))
  return {
    partners: ranked.slice(0, 5), reserve: ranked.slice(5, 10), hasMore: ranked.length > 10, mode: 'catalog',
    notice: 'Rezultate din catalogul public. Nu confirmă interesul, disponibilitatea sau câștigurile unei colaborări noi.',
  }
}

export async function discoverPages(brief: CatalogBrief, signal: AbortSignal) {
  const result = await fetch(projectAsset('pages-catalog.json'), { signal })
  if (!result.ok) throw new Error('Public catalog unavailable')
  const catalog = await result.json() as Catalog
  if (catalog.version !== 1 || !Array.isArray(catalog.rows)) throw new Error('Invalid public catalog')
  return matchCatalog(brief, catalog)
}
