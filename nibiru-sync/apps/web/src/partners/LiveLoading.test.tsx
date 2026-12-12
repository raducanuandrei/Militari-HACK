import { LocaleProvider } from '../i18n/locale'
import { BatchResearch, Research } from './Research'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LiveLoading } from './LiveLoading'
import { PartnerReasons } from './PartnerReport'
import { asDiscovery } from './discoveryModel'

describe('LIVE loading', () => {
  it.each([['artist', 'artiști'], ['creator', 'creatori'], ['brand', 'branduri']] as const)('announces %s once without presenting placeholder data as results', (kind, label) => {
    const html = renderToStaticMarkup(<LiveLoading kind={kind} market="GB" />)
    expect(html).toContain('Căutăm ' + label)
    expect(html).toContain('Regatul Unit')
    expect(html).toContain('până la 5')
    expect(html.match(/role="status"/g)).toHaveLength(1)
    expect(html).toContain('aria-busy="true" aria-hidden="true"')
    expect(html.match(/class="nb-partner nb-skeleton"/g)).toHaveLength(5)
    expect(html.match(/data-current="true"/g)).toHaveLength(1)
    expect(html).not.toMatch(/<button|<a[ >]|<article|<img|<input|[0-9]%|<progress/)
  })
})

it('uses the verified pro and open question rather than presenting a generated proposal as evidence', () => {
  const { partners } = asDiscovery({ mode: 'live', partners: [{
    id: 'wd-Q2', name: 'Test', category: 'Artist', rationale: 'Raport', activation: 'O idee generată',
    pros: ['Gen comun: Trap'], cons: ['Ce condiții are colaborarea?'],
    evidence: [{ title: 'Test', url: 'https://www.wikidata.org/wiki/Q2' }],
  }] })
  const html = renderToStaticMarkup(<PartnerReasons partner={partners[0]} />)
  expect(html).toContain('Gen comun: Trap')
  expect(html).toContain('Ce condiții are colaborarea?')
  expect(html).not.toContain('O idee generată')
})

it('localizes the market and the independent web research prompt with no placeholder data', () => {
  const html = renderToStaticMarkup(<LocaleProvider initialLocale="en">
    <LiveLoading kind="artist" market="GB" />
    <Research onStart={() => {}} />
    <BatchResearch state={{ active: true, pending: true, notice: '', result: undefined, reset() {}, async search() {} }} />
  </LocaleProvider>)
  for (const text of ['Finding artists', 'United Kingdom', 'up to 5', 'Start web search', 'API charges', '30 days', 'checking public sources']) {
    expect(html).toContain(text)
  }
  expect(html).not.toMatch(/Regatul Unit|Căutăm|Verificăm|Opțional|<img/)
})
