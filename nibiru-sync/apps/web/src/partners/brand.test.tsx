import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { reminder } from './connectTools'
import { OfferComposer } from './Offer'

it('uses SYNQ on new offers and reminders without rewriting the partner or event', () => {
  const draft = { partnerName: 'Nibiru Arena', title: 'Seară la Nibiru', activation: 'Concert', deliverables: 'Afiș', cashAmount: null }
  const offer = renderToStaticMarkup(<OfferComposer draft={draft} onBack={() => {}} />)
  const calendar = reminder(draft, new Date('2027-01-02T10:00:00Z'), new Date('2027-01-01T10:00:00Z'))
  expect(offer).toContain('SYNQ /')
  expect(calendar).toContain('PRODID:-//SYNQ//Connect//')
  for (const text of [offer, calendar]) {
    expect(text).toContain(draft.partnerName)
    expect(text).toContain(draft.title)
  }
})
