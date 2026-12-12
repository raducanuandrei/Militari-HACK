import { categories, goals } from './discoveryModel'

export type PartnerProfile = {
  role: 'brand' | 'artist' | 'creator'
  name: string
  category: string
  goal: string
}
export const profileNameLimit = 70
const profileKey = 'nb_profile_v1'
const skipKey = 'nb_profile_skipped_v2'

// This is a per-tab preference, not an authenticated identity or search payload.
// Reconstruct only known fields: no drafts, e-mail addresses or account tokens.
export function validProfile(value: unknown): PartnerProfile | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { role, name, category, goal } = value as Partial<PartnerProfile>
  if (role !== 'brand' && role !== 'artist' && role !== 'creator') return null
  if (typeof name !== 'string' || name.length > profileNameLimit || !name.trim()
    || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name)) return null
  if (!category || !categories.includes(category) || !goal || !goals.includes(goal)) return null
  return { role, name: name.trim(), category, goal }
}

export function readProfile() {
  try {
    const raw = sessionStorage.getItem(profileKey)
    if (raw && raw.length < 1024) return validProfile(JSON.parse(raw))
  } catch { /* Missing or blocked storage cannot prevent onboarding. */ }
  return null
}

export function storeProfile(value: PartnerProfile | null): boolean {
  const clean = validProfile(value)
  if (value !== null && !clean) return false
  try {
    if (clean) sessionStorage.setItem(profileKey, JSON.stringify(clean))
    else sessionStorage.removeItem(profileKey)
    return true
  } catch {
    // Don't restore a stale name after a failed edit (e.g. quota exceeded).
    try { sessionStorage.removeItem(profileKey) } catch { /* Storage is disabled. */ }
    return false
  }
}

export function skippedProfile() {
  try { return sessionStorage.getItem(skipKey) === '1' } catch { return false }
}

export function skipProfile() {
  try { sessionStorage.setItem(skipKey, '1') } catch { /* In-memory skip still works. */ }
}
