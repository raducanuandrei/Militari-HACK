import { describe, expect, it } from 'vitest'
import { displayEuro, messages, resolveLanguage, text } from './messages'

describe('RO/EN localization prep', () => {
  it('has a non-empty counterpart for every drafted message', () => {
    expect(Object.keys(messages.ro).sort()).toEqual(Object.keys(messages.en).sort())
    expect(Object.values(messages.en).every(v => v.trim())).toBe(true)
  })
  it('uses the link override, then saved preference, then the supported browser language', () => {
    expect(resolveLanguage('EN-GB', 'ro', ['ro-RO'])).toBe('en')
    expect(resolveLanguage('fr', 'ro', ['en-US'])).toBe('ro')
    expect(resolveLanguage('xx', null, ['fr-FR', 'en-US'])).toBe('en')
    expect(resolveLanguage()).toBe('ro')
  })
  it('does not confuse lack of evidence with non-delivery or a draft with a signed deal', () => {
    expect(text('en', 'ledger.noEvidence')).toBe('Not verified')
    expect(text('en', 'ledger.notDelivered')).toBe('Not delivered')
    expect(text('en', 'deal.requestContract')).toBe('Request contract')
    expect(text('en', 'replacement.unknown')).toContain('not confirmed')
  })
  it('formats the same EUR value without changing the amount', () => {
    expect(displayEuro('en', 1200)).toMatch(/1,200\.00/)
    expect(displayEuro('ro', 1200)).toMatch(/1\.200,00/)
  })
})
