import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { ContactHandoff } from './ContactHandoff'
import { blankBrief, englishInvitation, invitation, type Partner } from './discoveryModel'

const brief = {
  ...blankBrief, title: 'Winter launch', city: 'Iași', eventDate: '2027-01-03',
  audience: 'Private audience', contribution: 'Private notes', budgetEur: '82999',
}
const partner: Partner = {
  name: 'Artist A', id: 'alpha', category: '', rationale: '', activation: '',
  fit: null, risk: null, costEur: null, pros: [], cons: [], evidence: [],
  contactUrl: 'https://artist.example/booking', website: 'https://artist.example',
}
const props = { brief, partner, close: () => {}, saveDraft: () => {} }

describe('Discover → Connect', () => {
  it.each(['en', 'ro'] as const)('provides copy-only outreach in preview, without hidden data (%s)', locale => {
    const message = (locale === 'en' ? englishInvitation : invitation)(brief, partner)
    const html = renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
      <ContactHandoff {...props} authenticated={false} message={message}><span>Internal send</span></ContactHandoff>
    </LocaleProvider>)
    expect(html).toContain(locale === 'en' ? 'Copy message' : 'Copiază mesajul')
    expect(html).toContain(locale === 'en' ? 'Hello Artist A team' : 'Bună, echipa Artist A!')
    expect(html).toContain('Winter launch · Iași · 03.01.2027')
    expect(html).toContain('href="#discover"')
    expect(html).toContain('href="https://artist.example/booking"')
    expect(html).not.toMatch(/<form|<input|mailto:|Private audience|Private notes|82999|Internal send/)
  })

  it('passes the user edit into a review-only composer without guessing contact addresses', () => {
    const html = renderToStaticMarkup(<LocaleProvider initialLocale="en">
      <ContactHandoff {...props} partner={{ ...partner, contactUrl: 'javascript:unsafe', website: 'mailto:guess@artist.example' }}
        authenticated message="This is my custom invitation" />
    </LocaleProvider>)
    expect(html).toContain('This is my custom invitation')
    expect(html).toContain('Proposal for Artist A')
    expect(html).toContain('Preview email')
    expect(html).toMatch(/type="email"[^>]+value=""/)
    expect(html).not.toMatch(/javascript:|guess@|mailto:|Send via Gmail|Private notes|82999/)
  })
})
