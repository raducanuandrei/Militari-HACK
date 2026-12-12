import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { DiscoverySnapshot } from './Discover'
import { blankBrief, type Partner, type TargetKind } from './discoveryModel'

const artist: Partner = {
  id: 'name', name: 'Artist', category: '', fit: null, risk: null, costEur: null, contactUrl: '', website: '',
  pros: [], cons: [], rationale: '', activation: '',
  evidence: [{ title: 'Program', detail: 'Show 2025', url: 'https://example.com/show' }],
}

function render(partner: Partner, kind: TargetKind, locale: 'ro' | 'en', preview = true, disabled = false) {
  return renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
    <DiscoverySnapshot partner={partner} brief={{ ...blankBrief, title: 'New Day', targetKind: kind, eventDate: '2027-04-04', budgetEur: '99177' }}
      preview={preview} disabled={disabled} onAnalyze={() => {}} />
  </LocaleProvider>)
}

describe('Discover desktop details', () => {
  it('uses the selected source and requested date without inventing a fee or availability', () => {
    const html = render(artist, 'artist', 'ro')
    expect(html).toContain('New Day')
    expect(html).toContain('href="https://example.com/show"')
    expect(html).toContain('Show 2025')
    expect(html).toContain('2027-04-04')
    expect(html).toContain('De confirmat')
    expect(html).toContain('De negociat')
    expect(html).toContain('Simulează oferta')
    expect(html).not.toMatch(/99177|€|Pregătește oferta|mailto:|<form/)
  })

  it('keeps contributions distinct from fees, with a reference, never a quote', () => {
    const html = render({ ...artist, name: 'Partner', costEur: 1234.5 }, 'brand', 'en', false)
    expect(html).toContain('Contribution')
    expect(html).toContain('Unconfirmed')
    expect(html).toContain('Reference: €1,234.5')
    expect(html).toContain('Prepare offer')
    expect(html).not.toMatch(/Fee|99177|Simulate offer/)
  })

  it('blocks the shortcut during research and never displays an invented LIVE price', () => {
    const html = render({ ...artist, live: true, costEur: 1234, evidence: [] }, 'creator', 'en', true, true)
    expect(html).toContain('Fee')
    expect(html).toContain('To negotiate')
    expect(html).toContain('disabled=""')
    expect(html).not.toMatch(/€|href=|99177/)
  })
})
