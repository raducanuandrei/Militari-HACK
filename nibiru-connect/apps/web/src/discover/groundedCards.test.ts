import { describe, expect, it } from 'vitest'
import { groundedCards } from './groundedCards'

const sources = [{ title: 'Source 1', url: 'https://one.example/' }, { title: 'Source 2', url: 'https://two.example/' }]
const criteria = [
  { key: 'audience', status: 'supports', detail: 'Audience example', sourceUrl: sources[0].url },
  { key: 'delivery', status: 'partial', detail: 'Delivery example', sourceUrl: sources[1].url },
  { key: 'precedent', status: 'concern', detail: 'Precedent example', sourceUrl: sources[0].url },
]
const example = {
  id: 'grounded-ff1122cc0044bb77', name: 'Delia', category: 'Muzică și festivaluri', targetKind: 'artist',
  rationale: 'Delia test identity', evidenceCoverage: 100, fit: 53,
  pros: ['Unattributed pro'], cons: ['Unattributed con'],
  evidence: [
    { detail: 'Delia test identity', url: sources[0].url },
    ...criteria.map(item => ({ detail: item.detail, url: item.sourceUrl })),
  ],
  portrait: { url: '/partner-portraits/artist-delia.jpg', creditUrl: '/partner-portraits/credits.html#artist-delia' },
  report: { criteria, benefitRequester: 'Audience example', benefitPartner: 'Unattributed benefit', verificationQuestion: 'Confirm?' },
}
const first = (row: unknown) => groundedCards([row], sources, 'artist', 'en')[0]
describe('Google Search partner cards', () => {
  it('only shows attributed evidence, licensed local assets and the right localized category', () => {
    const row = first(example)
    expect(row.fit).toBe(53)
    expect(row.pros).toEqual(['Audience example'])
    expect(row.cons).toEqual(['Delivery example', 'Precedent example'])
    expect(row.category).toBe('Music & festivals')
    expect(row.grounded?.benefitRequester).toBe('Audience example')
    expect(row.grounded?.benefitPartner).toBe('')
    expect(row.portrait?.url).toMatch(/artist-delia.jpg$/)
    expect(row.portrait?.credit).toContain('CC BY-SA')
    expect(row.live).toBe(true)
    expect(row.demo).toBeUndefined()
    expect(row.contactUrl).toBe('')
  })
  it('rejects duplicate identities, cross-role and ungrounded results', () => {
    expect(groundedCards([example, { ...example, id: 'grounded-ff1122cc0044bb79' }], sources, 'artist', 'ro')).toHaveLength(1)
    expect(groundedCards([example], sources, 'brand', 'en')).toEqual([])
    expect(groundedCards([example], sources.slice(1), 'artist', 'ro')).toEqual([])
    expect(first({ ...example, rationale: 'Missing from evidence' })).toBeUndefined()
  })
  it('does not present a numeric score for incomplete or single-domain evidence', () => {
    const partial = { ...example, report: { criteria: criteria.slice(0, 2) }, evidenceCoverage: 70 }
    expect(first(partial).fit).toBeNull()
    expect(first(partial).grounded?.evidenceCoverage).toBe(70)
    expect(first({ ...example, fit: null }).fit).toBeNull()
    expect(first({ ...example, fit: 114 }).fit).toBeNull()
    const url = sources[0].url
    expect(first({ ...example, evidence: example.evidence.map(e => ({ ...e, url })),
      report: { criteria: criteria.map(c => ({ ...c, sourceUrl: url })) } }).fit).toBeNull()
    expect(first({ ...example, report: { criteria: [criteria[0], criteria[0], criteria[1]] } }).fit).toBeNull()
  })
  it('does not accept unrelated photos, raw mail or invented contacts', () => {
    expect(first({ ...example, name: 'Other' }).portrait).toBeUndefined()
    const row = first({ ...example, portrait: { ...example.portrait, url: 'https://image.example/test' },
      businessContact: { available: true, sourceUrl: 'mailto:any@example.org' },
      report: { verificationQuestion: 'Write to any@example.org' } })
    expect(row.portrait).toBeUndefined()
    expect(row.grounded?.businessSource).toBeUndefined()
    expect(row.grounded?.verificationQuestion).toBe('')
    expect(JSON.stringify(row)).not.toContain('any@example.org')
  })
})
