import { describe, expect, it } from 'vitest'
import { feeLabel, normalize, parseFee, pick, precedents, roles } from './model'

describe('member directory values', () => {
  it('converts displayed Euro rates to exact integer cents with both locale separators', () => {
    expect(parseFee(' 4000,05 ')).toBe(400005)
    expect(parseFee(' 4.2 ')).toBe(420)
    expect(parseFee('0')).toBe(0)
    expect(parseFee('')).toBe(null)
  })
  it('does not silently round, accept negative amounts, or exceed the server maximum', () => {
    expect(parseFee('10.005')).toBeUndefined()
    expect(parseFee('1 020,33')).toBeUndefined()
    expect(parseFee('-2')).toBeUndefined()
    expect(parseFee('10000000')).toBe(1_000_000_000)
    expect(parseFee('10000000.01')).toBeUndefined()
  })
  it('keeps a published zero distinct from quote-on-request', () => {
    expect(feeLabel('en', 0)).not.toBe(feeLabel('en', null))
    expect(feeLabel('ro', null)).toBe('Tarif la cerere')
    expect(pick('en', roles.artist)).toBe('Artist')
  })
  it('matches catalog text without case or accents', () => {
    expect(normalize('  România ')).toBe('romania')
  })
  it('requires source and photo-credit links for every published catalog entry', () => {
    for (const entry of precedents) {
      expect(entry.source).toMatch(/^https:\/\//)
      expect(entry.creditUrl).toMatch(/^https:\/\/commons\./)
      expect(entry.credit).toMatch(/CC(?:0| BY)/)
    }
  })
})
