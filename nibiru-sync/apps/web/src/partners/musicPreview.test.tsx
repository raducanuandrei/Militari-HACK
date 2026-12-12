import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { asDiscovery, blankBrief } from './discoveryModel'
import { musicPreview } from './musicPreview'
import { PartnerDialog } from './PartnerReport'

function live(qid: string, name: string) {
  return {
    id: 'wd-' + qid, live: true as const, name,
    evidence: [{ title: 'Wikidata', url: 'https://www.wikidata.org/wiki/' + qid, detail: '' }],
  }
}

describe('Curated artist releases', () => {
  it.each([
    ['Q12349', 'INNA', '8N6PNgh3rBM'],
    ['Q42907726', 'Killa Fonic', '09Or-73pMXI'],
    ['Q134310202', 'Bvcovia', 'AlkwRe0yFFc'],
    ['Q100347166', 'Nane', 'yHwdYR-96MI'],
    ['Q3981467', 'Tataee', 'POmFABZYoo4'],
    ['Q134310901', 'Ian', '6K5OO-9vs94'],
    ['Q28589212', 'Irina Rimes', 'O2JyOz2wFgk'],
    ['Q1377109', 'Delia Matache', 'EWvOMGj0OQY'],
    ['Q123738761', 'Azteca', 'lajvVPPbNfs'],
    ['Q5004286', 'byron', 'LIC2275QsCc'],
    ['Q669865', 'DJ Project', 'EH3J02PxY38'],
    ['Q104722897', 'Emy Alupei', 'skK5KIFeVt0'],
    ['Q56547554', 'Exploit', 'JNZAVcyWYKg'],
    ['Q6183160', 'JerryCo', 'Etpd-6X0bhc'],
    ['Q22278954', 'Macanache', 'TMu71cAON8Y'],
    ['Q18541788', 'MefX', '_QJhFqp_JKA'],
    ['Q36995', 'Miss Platnum', 'jUL_Zx5ex2w'],
    ['Q287410', 'Nicoleta Matei', 'ZNSLQKr0GS4'],
    ['Q101835476', 'Olivia Addams', 'zpQbBvAPmvQ'],
    ['Q11011175', 'Smiley', 'rKjqZH4XQiY'],
  ])('links %s from the actual live report, without a player', (qid, name, video) => {
    const data = asDiscovery({ mode: 'live', partners: [{
      ...live(qid, name), rationale: 'Raport', activation: 'Propunere', musicUrl: 'https://unverified.invalid/',
    }] })
    const html = renderToStaticMarkup(<PartnerDialog preview={false} contact={false}
      brief={{ ...blankBrief, targetKind: 'artist' }} partner={data.partners[0]}
      onAnalyze={() => {}} onClose={() => {}}
      batch={{ reset() {}, async search() {}, pending: false, notice: '', result: undefined, active: false }} />)
    expect(html).toContain('href="https://www.youtube.com/watch?v=' + video + '" target="_blank" rel="noopener noreferrer"')
    expect(html).not.toMatch(/unverified\.invalid|<audio|<iframe|autoplay/i)
  })

  it('rejects mismatched names, uncorroborated IDs, unknown profiles, and non-artists', () => {
    const artist = live('Q12349', 'Inna')
    for (const mismatch of [live('Q1', 'Inna'), live('Q12349', 'Smiley'),
      live('Q1', 'MGK666'), live('Q1', 'MGK'), { ...artist, evidence: [] },
      { ...artist, evidence: live('Q1', 'Inna').evidence }, { ...artist, id: 'artist-inna' }]) {
      expect(musicPreview('artist', mismatch)).toBeUndefined()
    }
    expect(musicPreview('brand', artist)).toBeUndefined()
    expect(musicPreview('creator', artist)).toBeUndefined()
  })

  it('keeps catalog links separate from Wikidata and ignores inherited property names', () => {
    const catalog = { id: 'artist-mgk666', name: 'MGK666', evidence: [] }
    expect(musicPreview('artist', catalog)?.url).toBe('https://www.youtube.com/watch?v=Q0mJyXbMJaE')
    expect(musicPreview('artist', { ...catalog, id: 'constructor' })).toBeUndefined()
    expect(musicPreview('artist', { ...catalog, id: 'wd-Q12349', name: 'Inna' })).toBeUndefined()
  })
})
