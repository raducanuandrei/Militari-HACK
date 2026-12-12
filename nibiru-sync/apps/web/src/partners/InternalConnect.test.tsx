import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { asDiscovery } from './discoveryModel'
import { Context, listingFor, type Listing, type Directory } from './internalDirectory'
import { InternalContact, ArtistBookingEditor, ListingTerms } from './InternalConnect'

const item: Listing = {
  partnerId: 'artist-byron', name: 'byron', revision: 'listing-revision', liveId: 'wd-Q123', updatedAt: '2028-07-01T00:00:00Z',
  booking: { feeCents: 74599, dates: { '2028-07-12': 'available', '2028-07-14': 'busy' }, details: 'Test set' },
}
const data: Directory = { viewer: 'test-viewer', own: [], published: [item] }
function candidate(mode: 'web' | 'catalog' | 'live', id = item.partnerId) {
  return asDiscovery({ mode, partners: [{ id, name: item.name, activation: 'test', rationale: 'test',
    catalogKey: item.partnerId, evidence: [{ title: 'Source', url: 'https://www.wikidata.org/wiki/' + id.slice(3) }] }] }).partners[0]
}

it('only recognizes a verified exact ID, never a self-asserted or generated slug', () => {
  expect(listingFor(data, candidate('catalog'))).toBe(item)
  expect(listingFor(data, candidate('live', 'wd-Q123'))).toBe(item)
  expect(listingFor(data, candidate('live', 'wd-Q124'))).toBeUndefined()
  expect(listingFor(data, candidate('web'))).toBeUndefined()
  expect(listingFor(data, { id: item.partnerId })).toBeUndefined()
  expect(listingFor(null, candidate('catalog'))).toBeUndefined()
})

function terms(eventDate: string, feeCents = item.booking.feeCents, locale: 'ro' | 'en' = 'en') {
  return renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
    <ListingTerms eventDate={eventDate} item={{ ...item, booking: { ...item.booking, feeCents } }} apply={() => {}} />
  </LocaleProvider>)
}

it('separates published rates from unknown rates and never infers an unlisted date', () => {
  expect(terms('2028-07-12')).toContain('€745.99')
  expect(terms('2028-07-12')).toContain('Use fee in proposal')
  expect(terms('2028-07-13')).toContain('Ask about this date')
  expect(terms('2028-07-14')).toContain('Unavailable')
  expect(terms('2028-07-14')).not.toContain('Use fee in proposal')
  expect(terms('2028-07-13', 0)).toContain('€0')
  expect(terms('2028-07-13', null)).toContain('Quote on request')
  expect(terms('2028-07-13', null)).not.toContain('Use fee in proposal')
  expect(terms('2028-07-13', null, 'ro')).toContain('Întreabă despre dată')
  expect(terms('2028-07-13', null, 'ro')).not.toContain('Available')
})

function contact(own: boolean, mode: 'web' | 'catalog') {
  return renderToStaticMarkup(<LocaleProvider initialLocale="en">
    <Context.Provider value={{ data: { ...data, own: own ? [item] : [] }, tick: 0, refresh() {}, onSend() {} }}>
      <InternalContact partner={candidate(mode)} message="Hello!" />
      <ArtistBookingEditor />
    </Context.Provider>
  </LocaleProvider>)
}

it('does not show delivery controls for unbound or self contacts and only offers edits for the owner', () => {
  expect(contact(false, 'catalog')).toContain('Send in SYNQ')
  expect(contact(false, 'catalog')).not.toContain('Update listing')
  expect(contact(false, 'web')).toContain('Choose email')
  expect(contact(false, 'web')).not.toContain('Send in SYNQ')
  expect(contact(true, 'catalog')).toContain('Update listing')
  expect(contact(true, 'catalog')).not.toContain('Send in SYNQ')
})
