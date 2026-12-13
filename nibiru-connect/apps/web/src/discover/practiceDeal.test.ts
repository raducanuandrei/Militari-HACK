import { describe, expect, it, vi } from 'vitest'
import { includePractice, practicePartners } from './practicePartners'
import { editPractice, initialPractice, openingTerms, paymentSchedule, practiceContract, practiceInbox, practiceRound, readPractice, savePractice } from './practiceDeal'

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

describe('practice inbox', () => {
  it('starts with one explicit counter, no implicit acceptance or contract, and keeps other chats fresh', () => {
    const [entry, ...others] = practiceInbox(undefined, 'ro')
    expect(entry.demo.member.name).toBe('Mira Stelar')
    expect(entry.status).toBe('counter')
    expect(others).toEqual([])
    const seed = initialPractice(entry.demo, 'ro')
    expect(seed.acceptedVersion).toBeUndefined()
    expect(seed.attachment).toBeUndefined()
    expect(seed.messages.map(m => m.mine)).toEqual([true, false, true, false])
    expect(seed.versions.map(v => v.terms.feeCents)).toEqual([130000, 140000])
    const [, counter] = seed.versions
    expect(paymentSchedule(counter, 'ro')).toContain('420,00')
    expect(paymentSchedule(counter, 'en')).toContain('€980.00')
    expect(savePractice(undefined, entry.demo, seed)).toBe(false)
  })

  it('preserves negotiated terms and balances cent rounding across installments', () => {
    const demo = practicePartners('en', 'artist', 'Mira')[0].demo
    const proposal = { ...openingTerms(demo, 'en'), fee: '1350.01', advance: '50', changes: '  One reshoot  ' }
    const [offer, counter] = practiceRound(demo, proposal)
    expect(paymentSchedule(offer, 'en')).toBe('50% upfront (€675.01) · €675.00 on delivery')
    expect(editPractice(counter).changes).toBe('One reshoot')
    expect(practiceContract(demo, counter).changes).toBe('One reshoot')
    expect(practiceRound(demo, { ...proposal, advance: '150' })).toEqual([])
  })

  it('stores the session by viewer without routing or serializing contact data', () => {
    const store = new Map<string,string>()
    vi.stubGlobal('sessionStorage', {
      getItem: (key:string) => store.get(key), setItem: (key:string,value:string) => store.set(key,value),
      removeItem: (key:string) => store.delete(key),
    })
    try {
      const demo = practicePartners('ro', 'festival', '', 'artist')[0].demo
      const session = { ...initialPractice(demo, 'ro'), updatedAt: new Date().toISOString() }
      expect(savePractice('one', demo, session)).toBe(true)
      expect(practiceInbox('one', 'en').map(entry => entry.demo.profile.key)).toEqual(['booking','mira'])
      expect(practiceInbox('two', 'en')).toHaveLength(1)
      expect(readPractice('one', demo)).toEqual(session)
      expect(readPractice('two', demo)).toBeUndefined()
      expect(savePractice('one', demo, { ...session, acceptedVersion: 4 })).toBe(true)
      expect(readPractice('one', demo)).toBeUndefined()
      expect(savePractice('one', demo, null)).toBe(true)
      expect(store.size).toBe(0)
    } finally { vi.unstubAllGlobals() }
  })
})
