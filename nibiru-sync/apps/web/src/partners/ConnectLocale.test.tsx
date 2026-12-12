import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { GmailConnection, GmailOutreach } from './GmailOutreach'
import { OfferComposer, OfferOwner, OfferRecipient } from './Offer'
import { reminder } from './connectTools'

const draft = { partnerName: 'Echipă', title: 'Seară', activation: 'Atelier', deliverables: 'Afiș', cashAmount: null }

it('translates offer controls, not user terms or management keys', () => {
  const html = renderToStaticMarkup(<LocaleProvider initialLocale="en">
    <OfferComposer draft={draft} onBack={() => {}} />
    <OfferOwner ownerToken="owner-key" onBack={() => {}} />
    <OfferRecipient token="recipient-key" />
  </LocaleProvider>)
  for (const text of ['SYNQ / OFFER', 'Prepare an offer', 'Negotiable', 'Create private link', 'SYNQ / PRIVATE',
    'SYNQ / INVITATION', 'Loading offer…', 'Echipă', 'Seară', 'Atelier', 'Afiș']) expect(html).toContain(text)
  expect(html).not.toMatch(/owner-key|recipient-key|Activarea propusă|Ofertă de parteneriat/)
})

it('preserves the original message and does not enable sending before review', () => {
  const html = renderToStaticMarkup(<LocaleProvider initialLocale="en">
    <GmailConnection /><GmailOutreach subject="Invitație" invitation="Păstrează acest mesaj." />
  </LocaleProvider>)
  for (const text of ['Replies stay in Gmail', 'Message for partner', 'Preview email', 'Invitație', 'Păstrează acest mesaj.']) {
    expect(html).toContain(text)
  }
  expect(html).not.toMatch(/Send via Gmail|mailto:|Previzualizează e-mailul|Destinatar/)
})

it('localizes private calendar exports while keeping the project and partner intact', () => {
  const event = reminder(draft, new Date('2027-01-02T10:00:00Z'), new Date('2027-01-01T10:00:00Z'), 'en')
  expect(event).toContain('PRODID:-//SYNQ//Connect//EN')
  expect(event).toContain('SUMMARY:Follow up with Echipă · Seară')
  expect(event).toContain('CLASS:PRIVATE')
  expect(event).not.toMatch(/ATTENDEE|Atelier|Afiș/)
})

it.each(['ro', 'en'] as const)('requests a missing title only before creating a private link (%s)', locale => {
  const render = (title: string) => renderToStaticMarkup(
    <LocaleProvider initialLocale={locale}><OfferComposer draft={{ ...draft, title }} onBack={() => {}} /></LocaleProvider>,
  )
  const label = locale === 'en' ? 'Project name for the partner' : 'Numele proiectului pentru partener'
  const untitled = render('  ')
  expect(untitled).toContain(label)
  expect(untitled).toMatch(/<input[^>]*required[^>]*value=""/)
  expect(untitled).toMatch(/<button class="nib-offer-primary" disabled/)
  expect(untitled).not.toMatch(/Untitled project|Proiect fără nume|Eveniment fără nume/)
  for (const term of [draft.partnerName, draft.activation, draft.deliverables]) expect(untitled).toContain(term)
  // A deliberately typed name is data, even if it matches a UI fallback.
  const named = render('Untitled project')
  expect(named).toContain('<h2>Untitled project</h2>')
  expect(named).not.toContain(label)
  expect(named).not.toMatch(/<button class="nib-offer-primary" disabled/)
})
