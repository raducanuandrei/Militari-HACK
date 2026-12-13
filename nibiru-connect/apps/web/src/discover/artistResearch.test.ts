import { describe, expect, it } from 'vitest'
import { artistEvidence } from './artistEvidence'
import { buildArtistResearch, compareArtistResearch } from './artistResearch'
import type { Partner } from './matchData'

const ids = [
  'artist-killa-fonic', 'artist-mgk666', 'artist-ian', 'artist-rava', 'artist-oscar',
  'artist-bvcovia', 'artist-irina-rimes', 'artist-delia', 'artist-inna', 'artist-subcarpati',
  'artist-byron', 'artist-dj-project', 'artist-manuel-riva', 'artist-catalin-bordea',
]
function artist(id: string, name = id): Partner {
  return {
    id, catalogKey: id, name, category: 'Artist', website: '', rationale: 'Inference to ignore',
    activation: 'Model outputs are not proof', evidence: [{ title: 'Announced programme', detail: 'A historical programme.', url: 'https://example.com/programme' }],
    fit: 77, risk: 15, costEur: 1212, pros: [], cons: [], contactUrl: '',
  }
}
const killa = artist('artist-killa-fonic', 'Killa Fonic')
const mgk = artist('artist-mgk666', 'MGK666')
const live: Partner = {
  ...artist('wd-Q12349', 'INNA'), catalogKey: undefined, live: true,
  evidence: [{ title: 'Wikidata · INNA', detail: 'Public identity only.', url: 'https://www.wikidata.org/wiki/Q12349' }],
}
const festival = { requesterRole: 'festival', targetRole: 'artist', genre: 'Trap', city: 'Costinești' } as const

describe('contextual artist research', () => {
  it('covers all 14 reviewed catalog identities, in both languages', () => {
    expect(Object.keys(artistEvidence).sort()).toEqual([...ids].sort())
    for (const id of ids) {
      const row = artist(id)
      const ro = buildArtistResearch(row, { targetRole: 'artist' }, 'ro')
      const en = buildArtistResearch(row, { targetRole: 'artist' }, 'en')
      expect(ro?.coverage).toBe('catalog')
      expect(en?.coverage).toBe('catalog')
      expect(ro?.interpretation).not.toEqual(en?.interpretation)
      expect(ro?.facts[0].evidence.url).toBe(row.evidence[0].url)
      expect(JSON.stringify({ ro, en })).not.toMatch(/1212|77%|15%|Model outputs/)
    }
  })

  it('explains why a festival listing and a concert listing are not the same evidence', () => {
    const report = compareArtistResearch([mgk, killa], festival, 'ro')
    expect(report?.summary).toContain('Killa Fonic')
    expect(report?.summary).toContain('slot într-un program de festival')
    expect(report?.criteria[0]).toContain('anunțul unui concert în Costinești')
    expect(report?.criteria[1]).toContain('program de festival')
  })

  it('changes the proposed task and verification for a brand campaign', () => {
    const ro = buildArtistResearch(killa, festival, 'ro')
    const forBrand = buildArtistResearch(killa, { ...festival, requesterRole: 'brand', goal: 'Clienți noi' }, 'ro')
    expect(ro?.interpretation).toContain('slot trap')
    expect(forBrand?.interpretation).toContain('coloană sonoră')
    expect(forBrand?.checks).toEqual(expect.arrayContaining([expect.stringContaining('clienți noi')]))
    expect(forBrand?.facts).toEqual(expect.arrayContaining([expect.objectContaining({ text: expect.stringContaining('Miami Bici') })]))
  })

  it('keeps artists with shared festival evidence tied and names useful differences', () => {
    const report = compareArtistResearch([artist('artist-ian', 'Ian'), artist('artist-bvcovia', 'Bvcovia')], festival, 'ro')
    expect(report?.summary).toContain('nu arată un câștigător clar')
    expect(report?.criteria.join(' ')).toContain('deschidere')
    const en = compareArtistResearch([artist('artist-rava', 'RAVA'), artist('artist-ian', 'Ian')], {
      requesterRole: 'artist', targetRole: 'artist', intent: 'collaboration',
    }, 'en')
    expect(en?.summary).toContain('do not show a clear winner')
    expect(en?.criteria.join(' ')).toContain('studio feature')
  })

  it('does not treat an appearance as an ambassador deal or headline slot', () => {
    const compare = [mgk, killa]
    const ambassador = { ...festival, requesterRole: 'brand', intent: 'brand_artist_ambassador' } as const
    expect(compareArtistResearch(compare, ambassador, 'en')?.summary).toContain('do not show a clear winner')
    expect(buildArtistResearch(killa, ambassador, 'en')?.tradeOff).toContain('does not establish an ambassador role')
    const headline = { ...festival, intent: 'find_headliner' }
    expect(buildArtistResearch(killa, headline, 'en')?.tradeOff).toContain('does not establish a headline slot')
    expect(compareArtistResearch(compare, headline, 'en')?.summary).toContain('do not show a clear winner')
  })

  it('uses a published soundtrack, not just studio credits, for a soundtrack objective', () => {
    const report = compareArtistResearch([artist('artist-rava', 'RAVA'), artist('artist-ian', 'Ian')], {
      requesterRole: 'creator', targetRole: 'artist', intent: 'creator_soundtrack',
    }, 'en')
    expect(report?.summary).toContain('Ian has a documented example')
    expect(report?.criteria.join(' ')).toContain('original or licensed song')
  })

  it('does not recommend an artist on genre alone when both lack objective-specific proof', () => {
    const report = compareArtistResearch([mgk, artist('artist-delia', 'Delia')], {
      requesterRole: 'creator', targetRole: 'artist', intent: 'creator_soundtrack', genre: 'Trap',
    }, 'en')
    expect(report?.summary).toContain('Genre alone does not determine the choice')
    expect(report?.decisionCheck).toContain('credited film')
  })

  it('labels identity-only results and does not rank incomplete evidence', () => {
    const en = buildArtistResearch(live, { targetRole: 'artist' }, 'en')
    expect(en?.coverage).toBe('identity-only')
    expect(en?.facts).toHaveLength(1)
    expect(compareArtistResearch([live, killa], festival, 'en')?.summary).toContain('no winner')
    expect(buildArtistResearch(live, { targetRole: 'brand' }, 'en')).toBeNull()
    expect(buildArtistResearch({ ...live, evidence: [{ ...live.evidence[0], url: 'https://example.com/wrong' }] },
      { targetRole: 'artist' }, 'en')).toBeNull()
  })

  it('does not imply a known performer matches an undocumented genre', () => {
    const report = buildArtistResearch(killa, { ...festival, genre: 'Electronică' }, 'en')
    expect(report?.tradeOff).toContain('Electronic')
    expect(report?.tradeOff).toContain('does not document')
    expect(compareArtistResearch([mgk, killa], { ...festival, genre: 'Jazz' }, 'en')?.summary).toContain('No profile')
  })
})
