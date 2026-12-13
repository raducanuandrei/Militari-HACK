import { requestSignal } from '../requestSignal'
import { request, roles, type Directory, type Member, type MemberRole } from './model'
import type { Target } from '../personalization/model'

export type ListedMember = Member & { sandbox: boolean }

const token = (value: unknown) => typeof value === 'string' && /^[A-Za-z0-9_-]{20,64}$/.test(value)
const memberId = (value: unknown) => typeof value === 'string' && /^member-[a-f0-9]{32}$/.test(value)

export function testOrigin() {
  return typeof window !== 'undefined' && location.hostname === '127.0.0.1' && location.protocol === 'https:'
}

// Only the authenticated, opt-in directory can supply a routable member. A
// catalog booking, email address, web result or matching name isn't a deal ID.
export async function memberDirectory(signal?: AbortSignal) {
  const response = await fetch('/api/v1/partners/connect/directory', {
    credentials: 'same-origin', cache: 'no-store', redirect: 'error', referrerPolicy: 'same-origin',
    signal: signal ?? requestSignal(10000),
  })
  if (!response.ok) throw new Error('Member directory unavailable')
  const { viewer }: Directory = await response.json()
  if (!token(viewer)) throw new Error('Missing directory session')
  const issued = new Map<Target, string>()
  const fixture = testOrigin() && response.headers.get('X-SYNQ-Test-Partners')
  if (fixture) {
    const ids = JSON.parse(fixture)
    for (const role of ['artist', 'brand', 'creator', 'festival'] as const) {
      if (memberId(ids?.[role])) issued.set(role, ids[role])
    }
  }
  async function search(query: string, role: MemberRole | null = null): Promise<ListedMember[]> {
    const result = await request<{ viewer: string; members: Member[] }>('connect/members/search', { viewer, query, role }, signal)
    if (result.viewer !== viewer || !Array.isArray(result.members)) throw new Error('Session changed')
    const samples = new Set(issued.values())
    return result.members.filter(entry => memberId(entry?.partnerId) && token(entry.revision) &&
      Object.hasOwn(roles, entry.role) && (!role || entry.role === role) && typeof entry.name === 'string' && entry.name.trim())
      .map(entry => ({ ...entry, sandbox: samples.has(entry.partnerId) }))
  }
  return { viewer, issued, search }
}
