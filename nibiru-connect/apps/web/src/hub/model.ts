import type { Brief } from '../engine/types'
import type { Proposal } from '../engine/proposal'
import { profiles, rosterFor, type Role } from '../data/demo/profiles'
import { runWindTunnel } from '../engine/windTunnel'
import { buildProposal } from '../engine/proposal'

export type Panel = 'connect' | 'home' | 'rank' | 'campaigns' | 'profile'
export const pages = { home: 'Sumar', work: 'Potriviri', campaigns: 'Campanii', connect:'Connect', rank: 'Clasament', profile: 'Profil' }
export const stages = ['Ciornă', 'Activă', 'Încheiată', 'Arhivată'] as const
export type Stage = (typeof stages)[number]
export type Campaign = { id: string; stage: Stage; text: string; brief: Brief; momentId: string; proposal: Proposal }
export type Identity = {
  name: string
  industry: string
  audience: string
  tags: string
  social: string
  colors: string
}
export type Account = {
  identity: Identity
  members: { name: string; access: string }[]
  links: string[]
  history: string[]
  read: boolean
  campaigns: Campaign[]
  limit: number
}
export function initial(role: Role): Account {
  const profile = profiles[role]
  const data = rosterFor(role)
  const brief = profile.example.brief
  const ev = runWindTunnel(brief, data).evaluations.find((e) => e.status === 'ELIGIBLE')!
  const m = data.moments.find((m) => m.id === ev.momentId)!
  const proposal = buildProposal(
    brief,
    m,
    ev,
    data.talents.find((t) => t.id === m.talentId),
  )
  return {
    identity: {
      name: profile.name,
      industry: { Brand: 'Băuturi funcționale', Artist: 'Muzică electronică', Festival: 'Evenimente muzicale' }[role],
      audience: role === 'Artist' ? 'Fani electro, 18–30 ani' : 'Public urban, 18–34 ani',
      tags: {
        Brand: 'Energie, urban, nightlife',
        Artist: 'House, DJ set, live',
        Festival: 'Muzică, comunitate, experiențe',
      }[role],
      social: '@' + profile.name.toLowerCase().replaceAll(' ', '.'),
      colors: '#7303EF, #25034E, #040308',
    },
    members: [
      { name: 'Iulia Veș', access: 'Editor' },
      { name: 'Dan Nori', access: 'Cititor' },
    ],
    links: ['Video scurt', 'Rețele sociale'],
    read: false,
    history: ['Profil demonstrativ creat'],
    limit: role === 'Artist' ? 12000 : role === 'Festival' ? 45000 : 25000,
    campaigns: [{ id: 'sample', text: profile.text, brief, stage: 'Activă', momentId: m.id, proposal }],
  }
}
export const events = ['Nocturne Sessions', 'Urban Echo Showcase', 'Club Pulse']
export const channels = ['Scenă LED', 'Conținut creatori', 'Transmisii live', 'Activări la festival']
const sample: [string, string, string, number, number, number, number, number, number, number][] = [
  ['Nordic Spark', 'Băuturi', 'Bar & sampling', 0, 3, 142000, 42000, 2480000, 1122, 18],
  ['Atelier Orbit', 'Modă', 'Studio foto', 1, 1, 94000, 18000, 1820000, 735, 14],
  ['Luma Pay', 'Fintech', 'Acces VIP', 0, 0, 82000, 26000, 1450000, 608, 12],
  ['Aqua Volta', 'Băuturi', 'Ecrane laterale', 2, 0, 68000, 24000, 1210000, 570, 8],
  ['Tera Bento', 'Gastronomie', 'Zona de gustări', 0, 1, 54000, 11000, 1080000, 495, 9],
  ['Miro Slice', 'Retail', 'Scena alternativă', 1, 2, 42000, 14500, 2040000, 440, 24],
  ['Netwave', 'Telecom', 'Stații de încărcare', 2, 3, 38000, 9000, 760000, 410, 6],
  ['Kanto Loop', 'Audio', 'Interviuri live', 1, 2, 31000, 6500, 690000, 340, 4],
  ['Viva Nori', 'Lifestyle', 'Colț de relaxare', 2, 1, 27000, 8000, 960000, 280, -3],
  ['Hertz Avenue', 'Muzică', 'Scena principală', 0, 0, 23000, 5000, 480000, 210, 7],
]
export const metrics = { emv: 'Valoare media', roi: 'ROI', views: 'Afișări' }
export type Metric = keyof typeof metrics
export const compact = (n: number) => n.toLocaleString('ro-RO', { notation: 'compact', maximumFractionDigits: 2 })
export const asMetric = (v: number, k: Metric) =>
  k === 'roi' ? v.toFixed(2).replace('.', ',') + '×' : compact(v) + (k === 'emv' ? ' €' : '')
export const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
export function ranking(metric: Metric, event: string, day: number, q: string) {
  return sample
    .map(([name, category, zone, e, c, emv, cost, views, minutes, growth], i) => {
      const ratio = day === 0 ? 1 : [0.24, 0.32, 0.44][(day + i) % 3]
      const value = Math.round(emv * ratio)
      return {
        name,
        category,
        zone,
        event: events[e],
        channel: channels[c],
        emv: value,
        cost,
        views: Math.round(views * ratio),
        minutes: Math.round(minutes * ratio),
        roi: (value - cost) / cost,
        growth: day === 0 ? growth : growth + day * ((i % 3) - 1),
      }
    })
    .filter((r) => (!event || r.event === event) && norm([r.name, r.zone, r.category].join(' ')).includes(norm(q)))
    .sort((a, b) => b[metric] - a[metric])
}
export type Sponsor = ReturnType<typeof ranking>[number]
export function distribution(rows: Sponsor[]) {
  const total = rows.reduce((n, r) => n + r.emv, 0)
  return channels
    .map((channel) => ({
      channel,
      share: total ? (100 * rows.filter((r) => r.channel === channel).reduce((n, r) => n + r.emv, 0)) / total : 0,
    }))
    .sort((a, b) => b.share - a.share)
}
export function download(name: string, data: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([data], { type: type + ';charset=utf-8' }))
  Object.assign(document.createElement('a'), { href: url, download: name }).click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
export function csv(rows: Sponsor[], day: number) {
  const fields = [
    'Loc',
    'Sponsor',
    'Categorie',
    'Festival',
    'Zonă',
    'Canal',
    'EMV EUR',
    'Investiție EUR',
    'ROI x',
    'Afișări',
    'Minute',
    'Evoluție %',
    'Perioadă',
    '[DATE DEMO FICTIVE]',
  ]
  return (
    '\ufeff' +
    [
      fields,
      ...rows.map((r, i) => [
        i + 1,
        r.name,
        r.category,
        r.event,
        r.zone,
        r.channel,
        r.emv,
        r.cost,
        r.roi.toFixed(3),
        r.views,
        r.minutes,
        r.growth,
        day ? 'Ziua ' + day : 'Total',
        'Demo',
      ]),
    ]
      .map((row) => row.join(';'))
      .join('\r\n')
  )
}
