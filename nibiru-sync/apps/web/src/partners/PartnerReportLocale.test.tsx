import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { PartnerDialog, PartnerReasons, Scoreboard } from './PartnerReport'
import { blankBrief, type Partner } from './discoveryModel'

const brief = { ...blankBrief, targetKind: 'artist' as const, title: 'Zi de vară', city: 'Iași', category: 'Sport și fitness', goal: 'Clienți noi', budgetEur: '857777', audience: 'secret' }
const partner: Partner = {
  id: 'one', name: 'Seară', category: 'Concert', fit: null, risk: null, costEur: null, contactUrl: '', website: '',
  pros: [], cons: [], rationale: 'Context', activation: 'Idee originală.',
  evidence: [{ title: 'Sursă', detail: 'Program', url: 'https://example.com' }],
}

function render(locale: 'ro' | 'en', draft?: string) {
  return renderToStaticMarkup(<LocaleProvider initialLocale={locale}>
    <Scoreboard partner={partner} kind="brand" />
    <PartnerReasons brief={brief} partner={partner} />
    <PartnerDialog preview brief={brief} partner={partner} contact draft={draft} onClose={() => {}} onAnalyze={() => {}}
      batch={{ pending: false, notice: '', result: undefined, reset: () => {}, search: async () => {}, active: false }} />
  </LocaleProvider>)
}

it('localizes labels and the starter invitation, not evidence, names or private inputs', () => {
  const en = render('en')
  expect(en).toContain('New customers')
  expect(en).toContain('Simulate offer for Seară')
  expect(en).toContain('Fee unknown')
  expect(en).toContain('Hello Seară team')
  expect(en).toContain('Zi de vară · Iași')
  expect(en).toContain('Sursă')
  expect(en).not.toMatch(/857777|secret|Înapoi|Onorariu necunoscut/)
  expect(render('ro')).toContain('Bună, echipa Seară!')
})

it('preserves personal edits including a deliberately empty draft', () => {
  for (const locale of ['ro', 'en'] as const) {
    expect(render(locale, 'Ciorna mea')).toContain('Ciorna mea')
    expect(render(locale, '')).not.toMatch(/Hello Seară|Bună, echipa/)
  }
})
