import { afterEach, describe, expect, it, vi } from 'vitest'
import { readProfile, skippedProfile, skipProfile, storeProfile, validProfile } from './profileSession'

const profile = { role: 'creator' as const, name: 'Studio Nord', category: 'Sport și fitness', goal: 'Expunere' }
function setup() {
  const values = new Map<string, string>()
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  })
  return values
}

afterEach(() => vi.unstubAllGlobals())

describe('Local profile', () => {
  it('only stores explicitly saved fields and never the brief or a contact', () => {
    const values = setup()
    const withExtra = { ...profile, name: '  Studio Nord ', token: 'private' }
    expect(storeProfile(withExtra)).toBe(true)
    expect([...values.values()].map(item => JSON.parse(item))).toEqual([profile])
    expect(readProfile()).toEqual(profile)
    expect(storeProfile({ ...profile, role: 'artist' })).toBe(true)
    expect(readProfile()?.role).toBe('artist')
    expect(storeProfile(null)).toBe(true)
    expect(readProfile()).toBeNull()
    expect(values.size).toBe(0)
  })
  it('rejects invalid roles, lengths, invisible names, interests and objectives', () => {
    for (const bad of [null, [], {}, ...[
      { role: 'constructor' }, { role: 'actor' }, { name: 222 }, { name: ' ' }, { name: 'a'.repeat(71) },
      { name: 'a\n' }, { name: 'a\u202e' }, { goal: '??' }, { category: 'Untrusted' },
    ].map(fields => ({ ...profile, ...fields }))]) expect(validProfile(bad)).toBeNull()
    expect(validProfile({ ...profile, role: 'brand', name: 'a'.repeat(70) })).toBeTruthy()
  })
  it('ignores malformed session data and does not treat the old intro flag as a completed profile', () => {
    const values = setup()
    values.set('nb_intro_seen_v1', '1')
    expect(skippedProfile()).toBe(false)
    storeProfile(profile)
    values.set('nb_profile_v1', '{')
    expect(readProfile()).toBeNull()
    skipProfile()
    expect(skippedProfile()).toBe(true)
  })
  it('removes stale profile on quota failure and still works with blocked storage', () => {
    setup()
    storeProfile(profile)
    sessionStorage.setItem = () => { throw new Error('full') }
    expect(storeProfile({ ...profile, name: 'Alt nume' })).toBe(false)
    expect(readProfile()).toBeNull()
    vi.stubGlobal('sessionStorage', undefined)
    expect(readProfile()).toBeNull()
    expect(storeProfile(profile)).toBe(false)
    expect(storeProfile(null)).toBe(false)
    expect(skippedProfile()).toBe(false)
    expect(() => skipProfile()).not.toThrow()
  })
})
