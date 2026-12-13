export type ConnectedLanguage = 'ro' | 'en'
export type ConnectedRole = 'artist' | 'brand' | 'creator'
export type ConnectedMember = { partnerId: string; name: string; role: ConnectedRole; revision: string; service?: string; feeCents?: number | null }
export type ConnectedDirectory = { viewer: string; member?: ConnectedMember | null }
export type ConnectedMessage = { text: string; mine: boolean; sentAt: string }
export type ConnectedThread = {
  threadId: string
  partnerId: string
  name: string
  member?: boolean
  received: boolean
  counterpartName?: string
  counterpartRole?: ConnectedRole
  revision: string | null
  service?: string
  feeCents?: number | null
  messages: ConnectedMessage[]
}
export type ConnectedInbox = { viewer: string; threads: ConnectedThread[] }

export type DealTerms = {
  feeCents: number
  service: string
  deliverables: string
  deadline: string
  rights: string
  exclusivity: string
}
export type DealVersion = { version: number; mine: boolean; sentAt: string; terms: DealTerms }
export type DealState = {
  viewer: string
  threadId: string
  versions: DealVersion[]
  acceptedVersion: number | null
  dossierId: string | null
}
export type Draft = Omit<DealTerms, 'feeCents'> & { fee: string }

export class ConnectedRequestError extends Error {
  readonly status: number

  constructor(status: number) {
    super(`Connect request returned ${status}`)
    this.status = status
  }
}

// Only transport failures and retryable HTTP statuses may retain an already
// authenticated draft. Schema errors, identity changes and denials fail closed.
export function isTransientRefresh(error: unknown) {
  return error instanceof ConnectedRequestError &&
    (error.status === 0 || error.status === 408 || error.status === 429 || (error.status >= 500 && error.status < 600))
}

export function lostConnectAccess(error: unknown) {
  return error instanceof ConnectedRequestError && [401, 403, 404].includes(error.status)
}

export async function connectRequest<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/v1/partners/connect/' + path, {
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'same-origin',
    signal,
    ...(body && {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  }).catch(error => {
    if (error instanceof TypeError || error?.name === 'TimeoutError') throw new ConnectedRequestError(0)
    throw error
  })
  if (!response.ok) throw new ConnectedRequestError(response.status)
  return response.json()
}

export const termLimits = { service: 160, deliverables: 1800, rights: 600, exclusivity: 600 } as const

export function termsToDraft(terms?: DealTerms, thread?: ConnectedThread): Draft {
  const feeCents = terms?.feeCents ?? thread?.feeCents
  return {
    service: terms?.service ?? thread?.service ?? '',
    fee: feeCents == null ? '' : (feeCents / 100).toFixed(2),
    deliverables: terms?.deliverables ?? '',
    deadline: terms?.deadline ?? '',
    rights: terms?.rights ?? '',
    exclusivity: terms?.exclusivity ?? '',
  }
}

export function validTerms(draft: Draft): DealTerms | null {
  const raw = draft.fee.trim().match(/^(\d{1,8})(?:[.,](\d{1,2}))?$/)
  if (!raw) return null
  const feeCents = Number(raw[1]) * 100 + Number((raw[2] ?? '').padEnd(2, '0'))
  const service = draft.service.trim()
  const deliverables = draft.deliverables.trim()
  const rights = draft.rights.trim()
  const exclusivity = draft.exclusivity.trim()
  const deadline = draft.deadline
  const date = new Date(deadline + 'T00:00:00Z')
  if (!service || !deliverables || feeCents > 1_000_000_000 || !/^\d{4}-\d{2}-\d{2}$/.test(deadline)
    || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== deadline
    || service.length > termLimits.service || deliverables.length > termLimits.deliverables
    || rights.length > termLimits.rights || exclusivity.length > termLimits.exclusivity) return null
  return { feeCents, service, deliverables, deadline, rights, exclusivity }
}

export function assertDeal(state: DealState, viewer: string, threadId: string): DealState {
  if (state.viewer !== viewer || state.threadId !== threadId || !Array.isArray(state.versions)) {
    throw new ConnectedRequestError(403)
  }
  return state
}

export function getDeal(viewer: string, threadId: string, signal?: AbortSignal) {
  return connectRequest<DealState>('deals/' + encodeURIComponent(threadId), undefined, signal)
    .then(state => assertDeal(state, viewer, threadId))
}

export function acceptedSnapshot(deal: DealState) {
  return deal.dossierId && deal.acceptedVersion !== null
    ? deal.versions.find(version => version.version === deal.acceptedVersion)
    : undefined
}

export async function getInbox(signal?: AbortSignal, onViewer?: (viewer: string) => void): Promise<ConnectedInbox> {
  const { viewer } = await connectRequest<ConnectedDirectory>('directory', undefined, signal)
  if (typeof viewer !== 'string' || !viewer.trim()) throw new ConnectedRequestError(403)
  // Clear a previous viewer before a second request that might time out.
  if (!signal?.aborted) onViewer?.(viewer)
  const result = await connectRequest<ConnectedInbox>('inbox', undefined, signal)
  if (result.viewer !== viewer || !Array.isArray(result.threads)) throw new ConnectedRequestError(403)
  return result
}

export function normalizeSearch(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()
}

export function eur(cents: number, language: ConnectedLanguage) {
  return new Intl.NumberFormat(language === 'ro' ? 'ro-RO' : 'en-GB', {
    style: 'currency', currency: 'EUR', minimumFractionDigits: 2,
  }).format(cents / 100)
}

// A new version from the same participant is a revision, not a reply.
export function offerSummary(version: DealVersion, prior: DealVersion | undefined, language: ConnectedLanguage) {
  const ro = language === 'ro'
  const delta = prior ? version.terms.feeCents - prior.terms.feeCents : 0
  const label = !prior ? (ro ? 'Ofertă' : 'Offer')
    : prior.mine === version.mine ? (ro ? 'Ofertă revizuită' : 'Revised offer')
      : (ro ? 'Contraofertă' : 'Counteroffer')
  const change = !prior ? '' : (delta === 0
    ? (ro ? 'Aceeași sumă' : 'Same amount')
    : (delta > 0 ? '+' : '−') + eur(Math.abs(delta), language))
    + (ro ? ' față de v' : ' vs v') + prior.version
  return { label, change }
}

export function offerTurn(version: DealVersion, language: ConnectedLanguage) {
  return version.mine
    ? (language === 'ro' ? 'Aștepți răspunsul partenerului' : 'Waiting for your partner')
    : (language === 'ro' ? 'E rândul tău să răspunzi' : 'Your turn to respond')
}

export function deadlineCalendar(dossierId: string, version: DealVersion, now = new Date()): string {
  const clean = (value: string) => value.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
  const deadline = version.terms.deadline.replaceAll('-', '')
  const timestamp = now.toISOString().replaceAll('-', '').replaceAll(':', '').replace(/\.\d{3}Z$/, 'Z')
  const safeId = dossierId.replace(/[^A-Za-z0-9_-]/g, '')
  // Fold long UTF-8 content lines per iCalendar, preserving complete characters.
  function fold(line: string) {
    const encoder = new TextEncoder()
    const lines: string[] = []
    let chunk = ''
    let size = 0
    for (const char of line) {
      const bytes = encoder.encode(char).length
      if (size + bytes > 75) {
        lines.push(chunk)
        chunk = ' '
        size = 1
      }
      chunk += char
      size += bytes
    }
    lines.push(chunk)
    return lines.join('\r\n')
  }
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SYNQ//Connect//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + safeId + '-deadline@synq.invalid',
    'DTSTAMP:' + timestamp,
    'DTSTART;VALUE=DATE:' + deadline,
    'SUMMARY:' + clean(version.terms.service),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(fold).join('\r\n')
}
