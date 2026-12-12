import { describe, expect, it } from 'vitest'
import { blankBrief, briefPayload, categories, goals, interestsByKind, livePayload } from '../partners/discoveryModel'
import { matchCatalog } from '../partners/pagesCatalog'
import { resources, windows } from '../partners/strategy'
import { localizedOptions, optionLabel } from './options'
import type { Locale } from './messages'

describe('bilingual options and unmodified search inputs', () => {
  it('preserves the original wire values and their order for all filters', () => {
    for (const choices of [categories, goals, ...Object.values(interestsByKind), resources, windows]) {
      for (const locale of ['ro', 'en'] as const) {
        expect(localizedOptions(locale, choices).map(({ value }) => value)).toEqual(choices)
      }
    }
    expect(optionLabel('en', 'Sport și fitness')).toBe('Sports & fitness')
    expect(optionLabel('en', 'Cont propriu')).toBe('Cont propriu')
    expect(optionLabel('en', 'constructor')).toBe('constructor')
  })

  it('returns the same ordered catalog IDs and server payload after an English selection', () => {
    const row = {
      name: 'A', vertical: 'Music', website: '', niches: ['music'], cities: [], signals: [], goals: [],
      channels: [], source_title: '', source_summary: '', source_url: '', activation: '', target_kind: 'brand',
      artist_type: '', contact: '',
    }
    const catalog = {
      version: 1 as const, rows: [row, { ...row, name: 'B', goals: ['customers'] }],
      NICHES: { 'muzica si festivaluri': 'music' }, GOALS: { 'clienti noi': 'customers' },
      PUBLIC_GOALS: { customers: 'Clienți noi' }, BRAND_SECTORS: {}, GENRE_ALIASES: {},
    }
    function search(locale: Locale) {
      const category = localizedOptions(locale, categories).find(item =>
        item.label === (locale === 'en' ? 'Music & festivals' : 'Muzică și festivaluri'))!.value
      const goal = localizedOptions(locale, goals).find(item =>
        item.label === (locale === 'en' ? 'New customers' : 'Clienți noi'))!.value
      const brief = { ...blankBrief, category, goal, title: 'SYNQ', budgetEur: '1250' }
      const payload = briefPayload(brief)
      return {
        payload, live: livePayload(brief, 'GB'),
        ids: matchCatalog(payload, catalog).partners.map(p => p.id),
      }
    }
    expect(search('en').ids).toEqual(['brand-b', 'brand-a'])
    expect(search('ro')).toEqual(search('en'))
  })
})
