import { categories } from './discover/model'
import { inviteRoute } from './discover/privateInvitation'
import { cityLimit, objectiveKeys, objectives, targetKeys, type AccountRole, type Objective, type Preferences } from './personalization/model'
import { newId, portable } from './runtime'
import type { Profile } from './Portal'

const guestKey = 'synq:guest:v1'
const signedKey = 'synq:account-tab'
export const guestNameLimit = 60
export type Guest = { id: string; role: AccountRole; preferences: Preferences | null }

// Never read account data into the guest workspace. These are routing hints
// only; the server must confirm an actual session before any signed UI opens.
export function accountRoute() {
  const params = new URLSearchParams(location.search)
  if (inviteRoute(location.hash) || params.get('account') === '1' || ['failed', 'complete'].includes(params.get('auth') ?? '')) return 'required'
  if (params.get('demo') === '1') return null
  try {
    if (sessionStorage.getItem(signedKey) === '1' || /(?:^|;\s*)session=/.test(document.cookie)) return 'check'
  } catch { /* No storage: the public workspace still works. */ }
  return null
}

export function markSignedTab(signed: boolean) {
  try {
    if (signed) sessionStorage.setItem(signedKey, '1')
    else sessionStorage.removeItem(signedKey)
  } catch { /* Advisory only. */ }
}

export function guestName(input: string): string {
  return input.replace(/[\p{Cc}\p{Cf}]/gu, '').trim().replace(/\s+/gu, ' ').slice(0, guestNameLimit)
}

function asGuest(name: string, guest: Guest): Profile {
  // Creator is a full Discover role, but is not among the legacy offline roles.
  const role = guest.role === 'festival' ? 'Festival' : guest.role === 'artist' ? 'Artist' : 'Brand'
  return { auth: false, name, role, guest }
}

export function rememberGuest(profile: Profile | null) {
  try {
    if (profile?.guest) sessionStorage.setItem(guestKey, JSON.stringify({ ...profile.guest, name: profile.name }))
    else sessionStorage.removeItem(guestKey)
  } catch { /* The visitor can still use the current screen in memory. */ }
}

export function createGuest(input: string, role: AccountRole, preferences: Preferences | null) {
  const profile = asGuest(guestName(input), { id: 'guest-' + newId(), role, preferences })
  rememberGuest(profile)
  return profile
}

export function editGuest(profile: Profile, preferences: Preferences | null) {
  if (!profile.guest) return profile
  const next = asGuest(profile.name, { ...profile.guest, role: preferences?.role ?? profile.guest.role, preferences })
  rememberGuest(next)
  return next
}

export function restoreGuest(): Profile | null {
  if (portable || accountRoute()) return null
  try {
    const saved = JSON.parse(sessionStorage.getItem(guestKey) ?? 'null')
    if (!saved || typeof saved.name !== 'string' || !guestName(saved.name) || !targetKeys.includes(saved.role)
      || typeof saved.id !== 'string' || !/^guest-\d{1,10}(-\d{1,10}){3}$/.test(saved.id)) return null
    const p = saved.preferences
    if (p !== null && (!p || !objectiveKeys.includes(p.intent) || objectives[p.intent as Objective].role !== saved.role
      || !(p.category === '' || categories.some(pair => pair[0] === p.category))
      || typeof p.city !== 'string' || p.city.length > cityLimit)) return null
    const preferences = p && { role: saved.role, intent: p.intent, city: p.city, category: p.category }
    return asGuest(guestName(saved.name), { id: saved.id, role: saved.role, preferences })
  } catch { return null }
}
