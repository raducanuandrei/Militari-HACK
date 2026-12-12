import type { ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '../../i18n/locale'
import Deal from '../Deal'
import { OfferComposer, OfferRecipient } from '../Offer'
import { bookingDraft, bookingTerms, type BookingPackage } from '../booking'
import { blankBrief } from '../discoveryModel'
import { labels } from './labels'
import { publicTerms } from './model'
import { OwnerFinance } from './OwnerFinance'

const fees: BookingPackage = {
  base: '3000', usage: 'paid90', rightsFee: '1050', exclusive: true, exclusiveFee: '450',
}
const breakdown = { baseCents: 300_000, rightsCents: 105_000, exclusivityCents: 45_000, otherCents: 0 }
const simulation = { expenses: '0', margin: '10', customers: '500', revenue: '25', emv: '9456' }
const conditions = bookingTerms(fees, 'Concert', 'Probă de sunet')
const terms = {
  title: 'Festival', partnerName: 'Artist', cashAmount: 4500, cashPayer: 'organizer' as const,
  activation: 'Concert', deliverables: conditions,
}
const partner = { name: terms.partnerName, category: '', website: '', rationale: '', activation: terms.activation, evidence: [] }

describe('Deal → Offer', () => {
  it('only serializes public Connect terms, even when the owner draft has private finance data', () => {
    const booking = bookingDraft(fees, terms.title, partner.name, partner.activation, conditions)
    expect(booking).toEqual(terms)
    const privateDraft = {
      ...terms, breakdown, simulation, budgetEur: 6483, marginCents: 275, ownerToken: 'private-token',
      negotiation: { id: 'private-opportunity' }, payments: [{ reference: 'private-note' }],
    }
    expect(publicTerms(privateDraft)).toStrictEqual(terms)
    expect(publicTerms({ ...privateDraft, cashAmount: null }).cashAmount).toBeNull()
    expect(publicTerms({ ...privateDraft, cashAmount: 0 }).cashAmount).toBe(0)
    const sponsor = { ...terms, cashPayer: 'partner' as const }
    expect(publicTerms({ ...privateDraft, ...sponsor })).toStrictEqual(sponsor)
  })

  it('does not prefill public offer text from private Discovery notes or internal budget', () => {
    for (const targetKind of ['artist', 'creator', 'brand'] as const) {
      const brief = { ...blankBrief, targetKind, contribution: 'PRIVATE-NEGOTIATION', budgetEur: '9876' }
      const html = renderToStaticMarkup(<Deal brief={brief} partner={partner} onBack={() => {}} onOffer={() => {}} />)
      const fields = html.match(/<textarea\b[^>]*>[^<]*<\/textarea>/g) ?? []
      expect(fields).toHaveLength(2)
      expect(fields.join('')).not.toMatch(/PRIVATE-NEGOTIATION|9[.,\s]?876/)
    }
  })

  it.each([
    ['ro', ['Propus', 'Angajat', 'Plăți înregistrate']],
    ['en', ['Proposed', 'Committed', 'Recorded payments']],
  ] as const)('shows all three finance cards in %s on booking, sponsorship and the owner draft', (language, cards) => {
    const render = (view: ReactNode) => renderToStaticMarkup(<LocaleProvider initialLocale={language}>{view}</LocaleProvider>)
    const composer = render(<OfferComposer draft={{ ...terms, breakdown, simulation }} onBack={() => {}} />)
    const deals = (['artist', 'creator', 'brand'] as const).map(targetKind => render(
      <Deal brief={{ ...blankBrief, targetKind }} partner={partner} onBack={() => {}} onOffer={() => {}} readOnly />,
    ))
    for (const html of [composer, ...deals]) {
      for (const label of cards) expect(html).toContain(label)
    }
    for (const html of deals) expect(html).not.toMatch(/Pregătește oferta|Prepare an offer/)
    const t = labels[language]
    expect(composer).toContain(`450 ${t.customerUnit}`)
    for (const label of [t.base, t.rights, t.exclusivity, t.other, t.scenarioRoi, t.measuredRoi, t.emv]) {
      expect(composer).toContain(label)
    }
    const loading = render(
      <OwnerFinance ownerToken="private-token" opportunityId="private-id" revision={1} partnerName="Artist" />,
    )
    expect(loading).toContain(t.loading)
    expect(loading).not.toMatch(/private-token|private-id|<form/)
    const recipient = render(<OfferRecipient token="recipient-key" />)
    expect(recipient).not.toMatch(/recipient-key|nf-panel|private-token|private-id/)
    expect(recipient).not.toContain(t.breakdown)
  })
})
