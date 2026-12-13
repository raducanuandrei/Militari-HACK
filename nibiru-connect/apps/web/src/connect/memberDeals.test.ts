import { afterEach, describe, expect, it, vi } from 'vitest'
import { acceptedSnapshot, assertDeal, deadlineCalendar, ConnectedRequestError, getInbox, isTransientRefresh, lostConnectAccess, normalizeSearch, offerSummary, offerTurn, termsToDraft, validTerms, type DealState } from './memberDeals'

const draft = { service: ' Concert ', deliverables: ' 1 set ', fee: '1500,95', deadline: '2028-02-29', rights: '', exclusivity: ' No competitors ' }

describe('Connected Deal', () => {
  it('distinguishes revisions from replies and shows the change from the prior version', () => {
    const offer = { version: 1, mine: true, sentAt: '', terms: validTerms(draft)! }
    const change = { ...offer, version: 2, terms: { ...offer.terms, feeCents: 150096 } }
    const reply = { ...offer, version: 3, mine: false }
    expect(offerSummary(offer, undefined, 'en')).toEqual({ label: 'Offer', change: '' })
    expect(offerSummary(change, offer, 'en')).toEqual({ label: 'Revised offer', change: '+€0.01 vs v1' })
    expect(offerSummary(reply, change, 'en')).toEqual({ label: 'Counteroffer', change: '−€0.01 vs v2' })
    expect(offerSummary(reply, offer, 'ro')).toEqual({ label: 'Contraofertă', change: 'Aceeași sumă față de v1' })
    expect(offerTurn(offer, 'en')).toBe('Waiting for your partner')
    expect(offerTurn(reply, 'ro')).toBe('E rândul tău să răspunzi')
  })
  it('creates integer cents from a bilingual currency input', () => {
    expect(validTerms(draft)).toEqual({ service: 'Concert', deliverables: '1 set', feeCents: 150095, deadline: '2028-02-29', rights: '', exclusivity: 'No competitors' })
    expect(validTerms({ ...draft, fee: '1.999' })).toBeNull()
    expect(validTerms({ ...draft, fee: '1e3' })).toBeNull()
    expect(validTerms({ ...draft, fee: '0' })?.feeCents).toBe(0)
    expect(validTerms({ ...draft, fee: '10000000.01' })).toBeNull()
  })
  it('rejects invalid dates and missing commercial details', () => {
    expect(validTerms({ ...draft, deadline: '2027-02-29' })).toBeNull()
    expect(validTerms({ ...draft, deliverables: ' ' })).toBeNull()
    expect(validTerms({ ...draft, service: 'X'.repeat(161) })).toBeNull()
  })
  it('exports only the agreed service title and date as a local calendar file', () => {
    const terms = validTerms({...draft, service: 'Show, film; ă'.repeat(7)})!
    const output = deadlineCalendar('example-dossier', { version: 3, mine: false, sentAt: '', terms }, new Date('2027-01-02T03:04:05.001Z'))
    expect(output).toContain('DTSTART;VALUE=DATE:20280229')
    expect(output).toContain('DTSTAMP:20270102T030405Z')
    expect(output).toContain('SUMMARY:Show\\, film\\; ă')
    expect(output).not.toContain('No competitors')
    for (const line of output.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75)
  })
  it('quotes the accepted version, even if an unrelated later version exists', () => {
    const terms = validTerms(draft)!
    const state: DealState = { viewer: 'artist', threadId: 't', versions: [
      { version: 1, mine: true, sentAt: '', terms },
      { version: 2, mine: false, sentAt: '', terms: { ...terms, feeCents: 200000 } },
    ], acceptedVersion: 1, dossierId: 'd' }
    expect(acceptedSnapshot(state)?.terms.feeCents).toBe(150095)
    expect(acceptedSnapshot({ ...state, dossierId: null })).toBeUndefined()
    expect(termsToDraft(state.versions[0].terms).fee).toBe('1500.95')
    expect(() => assertDeal(state, 'other', 't')).toThrow()
    expect(normalizeSearch('  Țință  ')).toBe('tinta')
  })
})

describe('Connect refresh boundaries', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('only keeps the current draft on temporary request failures', () => {
    for (const status of [0, 408, 429, 500, 503]) {
      expect(isTransientRefresh(new ConnectedRequestError(status))).toBe(true)
    }
    for (const status of [401, 403, 404]) {
      const error = new ConnectedRequestError(status)
      expect(lostConnectAccess(error)).toBe(true)
      expect(isTransientRefresh(error)).toBe(false)
    }
    expect(isTransientRefresh(new TypeError('Response schema mismatch'))).toBe(false)
    expect(isTransientRefresh(new SyntaxError('Not JSON'))).toBe(false)
  })

  it('reports the directory viewer before a disconnected inbox request', async () => {
    const viewer = vi.fn()
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({viewer:'changed'}))
      .mockRejectedValueOnce(new TypeError('Failed to fetch')))
    await expect(getInbox(undefined, viewer)).rejects.toMatchObject({ status: 0 })
    expect(viewer).toHaveBeenCalledWith('changed')
  })

  it('does not trust an inbox from a different session', async () => {
    vi.stubGlobal('fetch', vi.fn()
      .mockResolvedValueOnce(Response.json({viewer:'a'}))
      .mockResolvedValueOnce(Response.json({viewer:'b',threads:[]})))
    await expect(getInbox()).rejects.toMatchObject({ status: 403 })
  })
})
