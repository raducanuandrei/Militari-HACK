import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accountRoute, createGuest, editGuest, guestName, guestNameLimit, markSignedTab, rememberGuest, restoreGuest } from './guestSession'

describe('public SYNQ entry', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('location', { search: '', hash: '#discover' })
    vi.stubGlobal('document', { cookie: '' })
    vi.stubGlobal('sessionStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => store.set(key, value),
      removeItem: (key: string) => store.delete(key),
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('requires a visible, bounded name and isolates sessions with the same name', () => {
    expect(guestName('  \u200b\u200e\t ')).toBe('')
    expect(guestName('a'.repeat(100))).toHaveLength(guestNameLimit)
    const a = createGuest('  Luna   Music ', 'creator', null)
    expect(a.name).toBe('Luna Music')
    expect(a.guest?.id).not.toContain('Luna')
    const b = editGuest(a, { role: 'creator', intent: 'paid_campaigns', category: '', city: 'Iași' })
    expect(restoreGuest()).toEqual(b)
    expect(b.guest?.id).toBe(a.guest?.id)
    rememberGuest(null)
    expect(restoreGuest()).toBeNull()
    expect(createGuest(a.name, 'creator', null).guest?.id).not.toBe(a.guest?.id)
  })

  it('cannot turn storage into an authenticated session or load an invalid goal', () => {
    const a = createGuest('Atlas', 'festival', null)
    const edited = { ...a.guest, auth: true, name: a.name, listingInvitationPending: true }
    sessionStorage.setItem('synq:guest:v1', JSON.stringify(edited))
    expect(restoreGuest()).toEqual(a)
    sessionStorage.setItem('synq:guest:v1', JSON.stringify({ ...edited, preferences: {
      role: 'festival', intent: 'paid_campaigns', category: '', city: '',
    } }))
    expect(restoreGuest()).toBeNull()
  })

  it('prefers the guest link over sign-in hints, but not private links or account handoff', () => {
    const guest = createGuest('Studio', 'brand', null)
    expect(accountRoute()).toBeNull()
    markSignedTab(true)
    expect(accountRoute()).toBe('check')
    expect(restoreGuest()).toBeNull()
    location.search = '?demo=1'
    expect(restoreGuest()).toEqual(guest)
    for (const hash of ['#invite/' + 'a'.repeat(43), '#invitation/' + 'a'.repeat(32)]) {
      location.hash = hash
      expect(accountRoute()).toBe('required')
      expect(restoreGuest()).toBeNull()
    }
    location.hash = '#discover'
    for (const flag of ['auth=complete', 'auth=failed', 'account=1']) {
      location.search = '?demo=1&' + flag
      expect(accountRoute()).toBe('required')
      expect(restoreGuest()).toBeNull()
    }
  })
})
