import { describe, expect, it } from 'vitest'
import { asDiscovery, skipPartner } from './discoveryModel'
import type { Discovery } from './discoveryModel'
import { advanceRound, nextStep, shownProfiles } from './discoveryRounds'

function profiles(start: number, count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: 'wd-Q' + (i + start), name: 'Artist ' + (i + start),
    rationale: 'Context', activation: 'Propunere', contactUrl: 'https://example.org/contact',
    evidence: [{ title: 'Source', url: 'https://www.wikidata.org/wiki/Q' + (i + start) }],
  }))
}

function refill(data: Discovery, start: number, count: number) {
  return advanceRound(data, asDiscovery({ mode: data.mode, partners: profiles(start, count) }, shownProfiles(data)))
}

describe('Explicit discovery continuation', () => {
  it('allows another LIVE search after browsing only, keeping visible IDs but not unseen reserves', () => {
    const first = asDiscovery({ mode: 'live', partners: profiles(1, 8) })
    expect(nextStep(first)).toBe('reserve')
    expect(shownProfiles(first)).toHaveLength(5)
    expect(() => refill(first, 9, 1)).toThrow()
    const rest = advanceRound(first)
    expect(rest.partners.map(p => p.id)).toEqual(['wd-Q6','wd-Q7','wd-Q8'])
    expect(nextStep(rest)).toBe('live')
    const more = refill(rest, 6, 8)
    expect(more.partners.map(p => p.id)).toEqual(['wd-Q9','wd-Q10','wd-Q11','wd-Q12','wd-Q13'])
    expect(more.skipped).toHaveLength(8)
    expect(more.skipped?.[0].contactUrl).toContain('/contact')
    expect(first.skipped).toBeUndefined()
  })
  it('excludes all previous pages, including partial Skip and the last unseen card becoming visible', () => {
    let list = skipPartner(asDiscovery({ mode: 'live', partners: profiles(1, 8) }), 2)
    expect(shownProfiles(list)).toHaveLength(6)
    list = advanceRound(list)
    while (list.partners.length) list = skipPartner(list, 0)
    expect(nextStep(list)).toBe('live')
    expect(new Set(shownProfiles(list).map(p => p.id)).size).toBe(8)
    const fresh = refill(list, 9, 5)
    expect(shownProfiles(fresh)).toHaveLength(13)
  })
  it('stops after an empty or duplicate-only response without losing previous reports', () => {
    const first = asDiscovery({ mode: 'live', partners: profiles(1, 5) })
    for (const count of [0, 5]) {
      const empty = refill(first, 1, count)
      expect(empty.partners).toHaveLength(0)
      expect(empty.skipped).toEqual(first.partners)
      expect(nextStep(empty)).toBe('filters')
      expect(() => refill(empty, 6, 5)).toThrow()
    }
  })
  it('uses only catalog pages when hasMore is true, then asks to broaden the filters', () => {
    const first = asDiscovery({ mode: 'catalog', partners: profiles(1, 10), hasMore: true })
    const rest = advanceRound(first)
    expect(nextStep(rest)).toBe('catalog')
    expect(() => advanceRound(rest, { ...first, mode: 'live' })).toThrow()
    const last = refill(rest, 11, 3)
    expect(nextStep(last)).toBe('filters')
    expect(last.skipped).toHaveLength(10)
    expect(last.partners).toHaveLength(3)
    expect(nextStep(asDiscovery({ mode: 'catalog', partners: [] }))).toBe('filters')
  })
  it('never silently drops old exclusions to fit an API request', () => {
    const first = asDiscovery({ mode: 'live', partners: profiles(1, 5) })
    expect(nextStep({ ...first, skipped: Array(95).fill(first.partners[0]) })).toBe('live')
    expect(nextStep({ ...first, skipped: Array(96).fill(first.partners[0]) })).toBe('filters')
  })
})
