import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PartnerReasons, Scoreboard } from './PartnerReport'
import { blankBrief } from './discoveryModel'
import type { Brief, Partner } from './discoveryModel'

const brief: Brief = { ...blankBrief, targetKind: 'artist', genres: ['Trap', 'Rock'], city: 'Costinești' }
const artist: Partner = {
  id: 'artist-example', name: 'Test', category: 'Artist', fit: 60, risk: 50, costEur: null, contactUrl: '', website: '',
  pros: ['Festival 2023', 'Gen sau format comun: Trap.', 'Precedent în orașul ales.'],
  cons: ['Canalul de colaborare trebuie confirmat.'], rationale: 'Context', activation: 'Propune un set scurt.',
  evidence: [{ title: 'Festival 2023', detail: 'Program', url: 'https://example.com' }],
}

function render(value: Partial<Partner> = {}, context = brief) {
  const partner = { ...artist, ...value }
  return renderToStaticMarkup(<><Scoreboard partner={partner} kind={context.targetKind} /><PartnerReasons partner={partner} brief={context} /></>)
}

describe('Artist evidence, not coarse score bands', () => {
  it('distinguishes equally ranked artists by actual program, matched genre, invitation and unknowns', () => {
    const first = render()
    const second = render({ evidence: [{ ...artist.evidence[0], title: 'Show 2021' }], activation: 'Propune o sesiune acustică.' })
    expect(first).toContain('Trap · Costinești · Festival 2023')
    expect(first).not.toMatch(/Rock|De explorat|nb-score|%|€/)
    expect(first).toContain('Onorariu necunoscut')
    expect(first).toContain('Contact neconfirmat')
    expect(second).toContain('Show 2021')
    expect(second).toContain('sesiune acustică')
    expect(second).not.toContain('Festival 2023')
  })
  it.each(['Genul ales nu este documentat în acest profil.', 'Preferințele alese nu sunt documentate în acest profil.'])('makes missing genre evidence explicit on API and Pages: %s', reason => {
    const html = render({ pros: ['Festival 2023'], cons: [reason] })
    expect(html).toContain('Gen nedocumentat aici: Trap, Rock.')
    expect(html).not.toContain('Costinești')
  })
  it('separates booking constraints from a catalog idea, without repeating the city or artist', () => {
    const html = render({ evidence: [{ ...artist.evidence[0], title: 'Test · Arena Costinești, 2021' }], activation: 'Propune un set scurt. Confirmă drepturile de difuzare.' })
    expect(html).toContain('Trap · Arena Costinești, 2021')
    expect(html).toContain('CONTRA</h3><p>Confirmă drepturile de difuzare.')
    expect(html).toContain('IDEE</h3><p>Propune un set scurt.</p>')
    expect(html).toContain('Contact neconfirmat')
  })
  it('does not imply a lack of local evidence means the artist has never performed there', () => {
    const html = render({ pros: ['Festival 2023'], cons: ['Nu avem un precedent local pentru orașul ales.'] })
    expect(html).toContain('Catalogul nu confirmă apariții în Costinești.')
  })
  it('keeps LIVE facts and questions separate from generated ideas and monetary amounts', () => {
    const html = render({ live: true, pros: ['Gen relevant: Trap'], cons: ['Ce durată?'], contactUrl: 'https://example.com' })
    expect(html).toContain('Gen relevant: Trap')
    expect(html).toContain('Ce durată?')
    expect(html).toContain('IDEE</h3><p>Propune un set scurt.')
    expect(html).toContain('Pagină de contact')
    expect(html).not.toMatch(/nb-score|%|€|Festival 2023/)
  })
  it('keeps missing facts unknown, and preserves unrelated catalog modes', () => {
    expect(render({ cons: [], pros: [], evidence: [] })).toContain('Nu avem un reper')
    expect(render({}, { ...brief, targetKind: 'brand' })).toContain('nb-score')
  })
})
