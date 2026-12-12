import { describe, expect, it } from 'vitest'
import { demoDataset } from '../data/demo/dataset'
import { asDiscovery } from './matchData'
import { demoDraft, mailto, matchDraft, type MatchFilters } from './collaborationDraft'

const filters: MatchFilters = { role: 'brand', category: 'Muzică și festivaluri', genre: '', goal: 'Expunere' }
const record = {
  id: 'brand-example', name: 'Example', category: 'Apă și hidratare', costEur: 98765,
  website: 'https://example.org/', contactUrl: 'https://example.org/contact',
  rationale: 'Buget 98765 €', activation: '99% ROI', cons: ['private@example.org'], email: 'private@example.org',
  evidence: [{ title: 'Source', url: 'https://example.org/', detail: 'Private contact 0700123456' }],
}
function partner(fields: object = {}) {
  return asDiscovery({ mode: 'catalog', partners: [{ ...record, ...fields }] }).partners[0]
}

describe('collaboration email', () => {
  it.each(['ro', 'en'] as const)('personalises drafts from approved public fields in %s', lang => {
    const first = matchDraft(partner(), filters, lang, 'Public Alias')
    const second = matchDraft(partner({ name: 'Other', category: 'Retail alimentar' }), filters, lang)
    expect(first.to).toBe('')
    expect(first.subject).toContain('Example')
    expect(first.message).toContain('Public Alias')
    expect(first.message).toContain(lang === 'ro' ? 'hidratare' : 'refill point')
    expect(second.message).toContain(lang === 'ro' ? 'degustare' : 'tasting')
    expect(first.message).not.toMatch(/98765|ROI|@|0700123456|https:/)
    expect(first.message).toContain('?')
  })
  it('only uses a single explicitly approved address on the catalog record', () => {
    const approvedCollaborationEmail = 'bookings+group@example.org'
    expect(matchDraft(partner({ approvedCollaborationEmail }), filters, 'ro').to).toBe(approvedCollaborationEmail)
    expect(matchDraft(partner({ approvedCollaborationEmail: 'a@example.org,b@example.org' }), filters, 'ro').to).toBe('')
    const live = asDiscovery({ mode: 'live', partners: [{ ...record, approvedCollaborationEmail, id: 'wd-Q1',
      evidence: [{ title: 'Public', url: 'https://www.wikidata.org/wiki/Q1' }] }] }).partners[0]
    expect(matchDraft(live, filters, 'ro').to).toBe('')
  })
  it('keeps demo roles, event date and format distinct without copying private data', () => {
    const [set, tiktok] = demoDataset.moments
    const a = demoDraft('ro', 'Brand', 'Nordic Spark', set, 'Vlad Noir')
    const b = demoDraft('ro', 'Brand', 'Nordic Spark', tiktok, 'Ioana Pixel')
    expect(a.message).toContain('Vlad Noir')
    expect(a.message).toContain('20 martie 2027')
    expect(b.message).toContain('Ioana Pixel')
    expect(b.message).toContain('TikTok')
    expect(a.subject).not.toBe(b.subject)
    expect(a.message).not.toMatch(/3000|450|paid90/)
    expect(demoDraft('en', 'Artist', 'Nordic Spark', set, 'Vlad Noir').message).toContain('on behalf of Vlad Noir')
    expect(demoDraft('en', 'Festival', 'Nordic Spark', set, 'Vlad Noir').message).toContain('on behalf of Nocturne Sessions')
    for (const bad of ['private@example.org', 'Brand 0700 123 456', 'Team 7.000 EUR', 'Brand\nprivate']) {
      expect(demoDraft('ro', 'Brand', bad, set).message).not.toContain(bad)
    }
  })
  it('encodes user edits without creating recipient headers or requiring an inbox', () => {
    const draft = { to: '', subject: 'Café & team', message: 'A\nB &cc=x' }
    expect(mailto(draft)).toBe('mailto:?subject=Caf%C3%A9%20%26%20team&body=A%0D%0AB%20%26cc%3Dx')
    expect(mailto({ ...draft, to: 'a@example.org?bcc=x' })).toBeNull()
    expect(mailto({ ...draft, subject: 'Hello\r\nBcc: other@example.org' })).toBeNull()
  })
})
