import { describe, expect, it } from 'vitest'
import { catalogAngle, type MatchFilters } from './catalogAngles'
import { catalogDisplay } from './catalogDisplay'
import { matchDraft } from './collaborationDraft'
import { explainPartner } from './explainMatch'
import { asDiscovery } from './matchData'

const brief: MatchFilters = { role: 'brand', category: '', genre: '', goal: 'Expunere' }
const festival: MatchFilters = { ...brief, requesterRole: 'festival', intent: 'find_sponsors', goal: 'Finanțare' }
const [carrefour, lidl] = asDiscovery({ mode: 'catalog', partners: [{
  id: 'brand-carrefour-romania', name: 'Carrefour România', category: 'Retail alimentar',
  evidence: [{
    title: 'Carrefour România — experiențe Act for Good',
    url: 'https://carrefour.ro/corporate/actforgood/experiente',
    detail: 'Carrefour documentează un weekend culinar și alte ateliere susținute prin programul de loialitate.',
  }],
  activation: 'Propune un atelier cu producători locali și un cod opțional de revenire pentru participanți.',
  rationale: 'Other private text', fit: 30, risk: 50, pros: ['Carrefour România — experiențe Act for Good'],
  cons: ['Confirmă dacă obiectivul tău intră în tipul de colaborări acceptat.', 'Disponibilitate neconfirmată.', 'Costul nu este confirmat.'],
}, {
  id: 'brand-lidl-romania', name: 'Lidl România', category: 'Retail alimentar',
  evidence: [{
    title: 'Lidl × Electric Castle — activare culinară', url: 'https://corporate.lidl.ro/',
    detail: 'Lidl documentează amenajarea unor zone de gătit și servire de mâncare la Electric Castle.',
  }],
  activation: 'Propune o zonă de degustare.', rationale: 'Example',
}] }).partners

describe('catalog match context', () => {
  it.each(['ro', 'en'] as const)('grounds the slide and report in the same evidence without changing the score in %s', lang => {
    const snapshot = structuredClone(carrefour)
    const partner = catalogDisplay(carrefour, lang, brief)
    const explanation = explainPartner(partner, brief, lang)
    expect(explanation.summary).toContain('Act for Good')
    expect(explanation.summary).toMatch(/local producers|producători locali/)
    expect(explanation.reasons[0].detail).toEqual(partner.evidence[0].detail)
    expect(partner.evidence[0].url).toEqual(carrefour.evidence[0].url)
    expect(partner.cons[0]).toMatch(/loialitate|loyalty/)
    expect(partner.cons.join(' ')).not.toMatch(/Confirmă dacă obiectivul|Ask whether the partner/)
    expect(partner.cons.join(' ')).toMatch(/Disponibilitate neconfirmată|Availability unconfirmed/)
    expect(partner.cons.join(' ')).toMatch(/Costul nu este confirmat|Cost unconfirmed/)
    expect(partner).toMatchObject({ fit: 30, risk: 50, costEur: null })
    expect(carrefour).toEqual(snapshot)
    const peer = catalogAngle(lidl, brief, lang)!
    expect(peer.summary).toContain('Electric Castle')
    expect(peer.summary).not.toContain('Act for Good')
    expect(peer.check).not.toEqual(partner.cons[0])
  })

  it('distinguishes different objectives that share the same funding flag', () => {
    const artist = { ...festival, intent: 'artist_brands', requesterRole: 'artist' } as const
    const creator = { ...festival, intent: 'paid_campaigns', requesterRole: 'creator' } as const
    const answers = [festival, artist, creator].map(f => catalogAngle(carrefour, f, 'en')!)
    expect(answers[0].tradeOff).toContain('cash support')
    expect(answers[1].tradeOff).toContain('artist fee')
    expect(answers[2].tradeOff).toContain('advertising rights')
    expect(new Set(answers.map(answer => answer.summary)).size).toBe(3)
    expect(catalogAngle(carrefour, { ...creator, requesterRole: 'brand' }, 'en')!.tradeOff).not.toContain('advertising rights')
  })

  it('never applies another business’s precedent or rewrites live, stale or unknown source copy', () => {
    expect(catalogAngle({ ...carrefour, evidence: lidl.evidence }, brief, 'en')).toBeUndefined()
    expect(catalogAngle({ ...carrefour, live: true }, brief, 'en')).toBeUndefined()
    expect(catalogAngle({ ...carrefour, catalogKey: undefined }, brief, 'en')).toBeUndefined()
    expect(catalogAngle({ ...carrefour, evidence: [{ ...carrefour.evidence[0], detail: 'Changed' }] }, brief, 'en')).toBeUndefined()
  })

  it.each(['ro', 'en'] as const)('drafts a specific ask in %s using reviewed fields only', lang => {
    const draft = matchDraft(carrefour, { ...festival, category: 'private@example.org', genre: 'secret' }, lang, 'private@example.org')
    expect(draft.to).toBe('')
    expect(draft.subject).toContain('Carrefour România')
    expect(draft.message).toMatch(/Act for Good/)
    expect(draft.message).toMatch(/sponsorizare de festival|festival sponsorship/)
    expect(JSON.stringify(draft)).not.toMatch(/private|secret|\[|\]|events project|proiect în zona/i)
    expect(matchDraft(carrefour, festival, lang, 'Jazz Club').message).toContain('Jazz Club')
    expect(matchDraft(lidl, festival, lang).message).toContain('Electric Castle')
  })
})
