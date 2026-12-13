import { requestSignal } from '../requestSignal'
import { newId } from '../runtime'

const api = '/api/v1/partners/connect/invitations'
type Proposal = { subject: string; message: string }
type Status = { status: string; retryAt?: string }
const resumeKey = 'synq:pending-invitation'

class InviteError extends Error {
  code: number
  retryAt?: string
  constructor(code: number, retryAt?: string) {
    super('Invitation request failed')
    this.code = code
    this.retryAt = retryAt
  }
}

async function request<T>(path: string, body?: object): Promise<T> {
  const response = await fetch(api + path, { credentials: 'same-origin', cache: 'no-store',
    signal: requestSignal(20000), ...(body ? { method: 'POST',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}) })
  if (!response.ok) {
    const data = await response.json().catch(() => null)
    throw new InviteError(response.status, data?.detail?.retryAt)
  }
  return response.json()
}

const catalog = (key: string) => '/catalog/' + encodeURIComponent(key)
export const invitationStatus = (key: string) => request<{available: boolean; recipient: string | null}>(catalog(key) + '/status')
export async function sendInvitation(key: string, language: string, proposal: Proposal, expectedRecipient: string) {
  const draft = await request<Status & { id: string; canSend: boolean }>(catalog(key) + '/draft',
    { requestId: newId(), language, proposal, expectedRecipient })
  if (!draft.canSend) throw new InviteError(draft.retryAt ? 429 : 503, draft.retryAt)
  return request<Status>(catalog(key) + '/' + encodeURIComponent(draft.id) + '/confirm', { confirm: true })
}
export const claimInvitation = (token: string) =>
  request<{id: string; terms: Proposal}>('/claim', { token, confirm: true })
export const readInvitation = (id: string) =>
  request<{id: string; terms: Proposal}>('/' + encodeURIComponent(id))

export function inviteRoute(hash: string) {
  const route = /^#(invite|invitation)\/([A-Za-z0-9_-]+)$/.exec(hash)
  if (route?.[1] === 'invite' && route[2].length === 43) return { token: route[2] }
  if (route?.[1] === 'invitation' && route[2].length === 32) return { id: route[2] }
  return null
}

export function resumeInvite() {
  const existing = inviteRoute(location.hash)
  let stored: string | null = null
  try { stored = sessionStorage.getItem(resumeKey); sessionStorage.removeItem(resumeKey) } catch { /* Optional storage */ }
  if (existing) return existing
  if (['complete', 'failed'].includes(new URLSearchParams(location.search).get('auth') ?? '') && stored && /^[A-Za-z0-9_-]{43}$/.test(stored)) {
    history.replaceState(null, '', location.pathname + '#invite/' + stored)
    return { token: stored }
  }
  return null
}

export function saveInviteForSignIn(token: string) {
  try { sessionStorage.setItem(resumeKey, token); return true } catch { return false }
}
