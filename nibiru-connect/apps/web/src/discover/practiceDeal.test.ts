import { describe, expect, it } from 'vitest'
import { includePractice, practicePartners } from './practicePartners'
import { openingTerms, practiceContract, practiceRound } from './practiceDeal'

describe('local demo partners', () => {
  it('can be found by role, service and name but have no routable account data', () => {
    const rows = practicePartners('ro', '', 'Demo')
    expect(new Set(rows.map(row => row.id)).size).toBe(5)
    expect(practicePartners('ro', 'artist', 'concert')[0].name).toBe('Mira Stelar')
    expect(practicePartners('en', 'festival', 'Mira')).toEqual([])
    for (const row of rows) {
      expect(row.demo.local).toBe(true)
      expect(row.demo.member).not.toHaveProperty('partnerId')
      expect(row.demo).not.toHaveProperty('viewer')
      expect(row.contactUrl).toBe('')
      expect(row.id).toMatch(/^sample:/)
    }
  })
  it('inserts the requested demo first without duplicating profiles on subsequent pages', () => {
    const rows = includePractice([], 'artist', 'en', 'festival', 'dj')
    expect(rows.map(row => row.name)).toEqual(['Noct Vale', 'Mira Stelar'])
    expect(includePractice(rows, 'artist', 'en')).toEqual(rows)
  })
  it('models booking the other way round for an artist seeking a festival', () => {
    const demo = practicePartners('ro', 'festival', '', 'artist')[0].demo
    const terms = openingTerms(demo, 'ro')
    expect(terms.fee).toBe('1440')
    const [, counter] = practiceRound(demo, terms)
    expect(counter.terms.feeCents).toBe(132000)
    const contract = practiceContract(demo, counter)
    expect(contract.kind).toBe('artist-festival')
    expect(contract.admin.b.name).toContain('Atlas Parc')
  })
  it('uses the accepted counter, not the initial price or an earlier proposal', () => {
    const demo = practicePartners('en', 'artist', 'Mira', 'festival')[0].demo
    const terms = openingTerms(demo, 'en')
    for (const fee of ['0', '-1', 'Infinity']) expect(practiceRound(demo, { ...terms, fee })).toEqual([])
    const [, counter] = practiceRound(demo, { ...terms, fee: '1300' })
    const [, final] = practiceRound(demo, { ...terms, fee: '1300', deliverables: 'A new set' }, counter)
    const { input } = practiceContract(demo, final)
    expect(counter.terms.feeCents).toBe(140000)
    expect(input.acceptedVersion).toBe(4)
    expect(input.versions[0].terms).toMatchObject({ feeCents: 135000, deliverables: 'A new set', service: '[DEMO] 45-minute live set' })
  })
})
