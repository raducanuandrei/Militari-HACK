import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { catalogDisplay, displayCredit } from './catalogDisplay'
import { blankBrief, type Partner } from './discoveryModel'
import { ArtistFit } from './PartnerFit'
import { PartnerDialog } from './PartnerReport'
import { DiscoverySnapshot } from './Discover'

const source = {
  title: 'MGK666 · Arena de Vară Costinești, 2021', url: 'https://example.com/archive',
  detail: 'Anunțul de concert din Costinești prezintă un show de trap pe 21 august 2021.',
}
const brief = { ...blankBrief, targetKind: 'artist' as const, genres: ['Trap'], city: 'Costinești' }
const pros = [source.title, 'Gen sau format comun: Trap.', 'Precedent în orașul ales.', 'Merită explorat pentru expunere. Condițiile se confirmă direct.']
const artist: Partner = {
  id: 'artist-mgk666', name: 'MGK666', category: 'Artist · trap', fit: 75, risk: 55,
  contactUrl: '', website: '', costEur: null, evidence: [source],
  activation: 'Cere echipei de booking o ofertă pentru un set live. Separă onorariul de transport, producție și drepturile de filmare.',
  rationale: [source.detail, ...pros.slice(1)].join(' '), pros,
  cons: ['Canalul de colaborare trebuie confirmat.', 'Disponibilitate neconfirmată pentru 15.07.2027.', 'Încadrarea în bugetul de 1 800,5 € nu este confirmată.'],
}

function render(locale: 'ro' | 'en') {
  return renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
    <ArtistFit partner={artist} brief={brief} />
    <DiscoverySnapshot partner={artist} brief={brief} preview disabled={false} onAnalyze={() => {}} />
    <PartnerDialog preview brief={brief} partner={artist} contact={false} onClose={() => {}} onAnalyze={() => {}}
      batch={{ pending: false, notice: '', result: undefined, reset: () => {}, search: async () => {}, active: false }} />
  </LocaleProvider>)
}

describe('reviewed catalog translations', () => {
  it('uses the same MGK666 details on the card, in the report, and in the desktop sidebar', () => {
    const en = render('en')
    expect(en).toContain('Trap · Arena de Vară Costinești, 2021')
    expect(en.match(/Ask the booking team for a quote for a live set\./g)).toHaveLength(2)
    expect(en).toContain('Separate the artist’s fee from travel, production and filming rights.')
    expect(en).toContain('The Costinești concert announcement listed a trap show for 21 August 2021.')
    expect(en).toContain('Availability unconfirmed for 15/07/2027.')
    expect(en).toContain('€1,800.5')
    expect(en).toContain('https://example.com/archive')
    expect(en).not.toMatch(/Anunțul|Cere echipei|Separă|Precedent în|Gen sau|Merită|Disponibilitate|Încadrarea|Canalul/)
    const ro = render('ro')
    expect(ro).toContain(source.detail)
    expect(ro).toContain('Separă onorariul')
    expect(ro).not.toContain('Ask the booking team')
  })

  it('localizes Pages and API reason variants without changing scores or wire data', () => {
    const en = catalogDisplay({ ...artist, cons: [
      'Niciunul dintre genurile alese nu e documentat aici.', 'Precedent din 2021; cere condițiile actuale.',
      'Încadrarea în bugetul de 1.800,50 € nu este confirmată.',
    ] }, 'en')
    expect(en.cons).toEqual(['None of your selected genres are documented here.', 'Example from 2021. Ask for current terms.', 'Fit with your €1,800.5 budget is unconfirmed.'])
    expect(en.rationale).toContain('Matching genre or format: Trap.')
    expect(en).toMatchObject({ name: artist.name, id: artist.id, costEur: null, fit: 75, risk: 55 })
    expect(artist.evidence[0].detail).toBe(source.detail)
    expect(catalogDisplay(artist, 'ro')).toBe(artist)
  })

  it('keeps new evidence, free text, live output, attribution and URLs intact', () => {
    const live = { ...artist, live: true as const }
    expect(catalogDisplay(live, 'en')).toBe(live)
    const update = { ...artist, activation: 'Propunere nouă.', evidence: [{ ...source, detail: 'Sursa a fost actualizată.' }] }
    const en = catalogDisplay(update, 'en')
    expect(en.evidence[0]).toEqual(update.evidence[0])
    expect(en.activation).toBe(update.activation)
    expect(displayCredit('Foto: Nuță Lucian · CC BY-SA 2.0', 'en')).toBe('Photo: Nuță Lucian · CC BY-SA 2.0')
  })
})
