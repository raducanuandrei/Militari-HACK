import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider, type Locale } from '../i18n/locale'
import { ConnectThread } from './ConnectInbox'
import { ConnectDashboard } from './ConnectDashboard'
import type { OfferSummary } from './connectTools'

const item = {
  id: 'opaque', title: 'Ediție de iarnă', partnerName: 'Brand test',
  createdAt: '2026-03-28T15:00:00Z', expiresAt: '2026-04-04T15:00:00Z',
  cashAmount: 28973, ownerToken: 'secret', note: 'hidden reply',
}

function html(status: OfferSummary['status'], locale: Locale, age = 0) {
  return renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
    <ConnectThread item={{ ...item, status }} asOf={Date.parse(item.createdAt) + age} close={() => {}} />
  </LocaleProvider>)
}

describe('Connect workspace', () => {
  it('renders exactly one timeline and private owner gate, with no terms or mail loaded', () => {
    const markup = html('counter', 'ro')
    expect(markup.match(/nb-connect-thread/g)).toHaveLength(1)
    expect(markup.match(/nb-connect-action/g)).toHaveLength(1)
    expect(markup.match(/type="password"/g)).toHaveLength(1)
    expect(markup).toContain('Contraofertă')
    expect(markup).toContain('o nouă versiune')
    expect(markup).not.toMatch(/28973|secret|hidden reply|opaque|mailto:|<textarea|Gmail/)
  })

  it('provides localised, state-specific guidance, never inferring acceptance or delivery', () => {
    expect(html('interested', 'ro')).toContain('Nu există un contract semnat')
    expect(html('interested', 'en')).toContain('not a signed contract')
    expect(html('expired', 'en')).toContain('reply link has expired')
    expect(html('pending', 'en')).toContain('Check email separately')
    expect(html('pending', 'en', 48 * 3600000)).toContain('check that you sent')
    expect(html('declined', 'en')).not.toMatch(/Email partner|Set a reminder|datetime-local/)
    expect(html('declined', 'ro')).not.toMatch(/Scrie partenerului|Amintește-mi să revin|datetime-local/)
    expect(html('counter', 'en')).toContain('Ediție de iarnă')
  })

  it('keeps the inbox filter identifiers independent of language', () => {
    const markup = renderToStaticMarkup(<LocaleProvider initialLocale="en">
      <ConnectDashboard items={[{ ...item, status: 'counter' }]} selected="counter" onFilter={() => {}} />
    </LocaleProvider>)
    expect(markup).toMatch(/aria-pressed="true"[^]*?<strong>1<\/strong>[^]*?Counteroffers/)
    expect(markup).not.toMatch(/Contraoferte|28973|secret|hidden reply/)
  })
})
