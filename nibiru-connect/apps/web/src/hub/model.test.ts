import { describe, it, expect } from 'vitest'
import { ranking, csv, distribution, initial, events, type Metric } from './model'
import { roles, rosterFor } from '../data/demo/profiles'
import { runWindTunnel } from '../engine/windTunnel'

describe('Raportul de sponsorizare', () => {
  it.each<Metric>(['emv', 'roi', 'views'])('ordonează după %s', (metric) => {
    const rows = ranking(metric, '', 0, '')
    expect(rows).toHaveLength(10)
    expect(rows.every((r, i) => !i || r[metric] <= rows[i - 1][metric])).toBe(true)
  })
  it('păstrează totalul zilnic și împarte EMV între canale', () => {
    for (const event of events) {
      const rows = ranking('emv', event, 0, '')
      expect(distribution(rows).reduce((n, r) => n + r.share, 0)).toBeCloseTo(100)
      const daily = [1, 2, 3].flatMap((d) => ranking('emv', event, d, ''))
      for (const r of rows) expect(daily.filter((x) => x.name === r.name).reduce((n, x) => n + x.emv, 0)).toBe(r.emv)
    }
  })
  it('exportă doar selecția și ignoră diacriticele la căutare', () => {
    const rows = ranking('views', 'Club Pulse', 2, 'incarcare')
    expect(rows.map((r) => r.name)).toEqual(['Netwave'])
    expect(csv(rows, 2).split('\r\n')).toHaveLength(2)
    expect(csv(rows, 2)).toContain('Ziua 2')
    expect(csv(rows, 2)).not.toContain('Nordic Spark')
    expect(distribution([]).some((r) => r.share !== 0)).toBe(false)
  })
})
it.each(roles)('pornește %s cu o campanie eligibilă evaluată de motor', (role) => {
  const c = initial(role).campaigns[0]
  const e = runWindTunnel(c.brief, rosterFor(role)).evaluations.find((r) => r.momentId === c.momentId)
  expect(e?.status).toBe('ELIGIBLE')
  expect(e?.price.totalEur).toBe(c.proposal.price.totalEur)
})
