import type { Locale } from '../i18n/locale'
import type { OfferDraft } from '../partners/Offer'

const statuses = {
  requested: 'Solicitat',
  in_review: 'În revizuire',
  archived: 'Arhivat',
}

const englishStatuses: Record<keyof typeof statuses, string> = {
  requested: 'Requested',
  in_review: 'Under review',
  archived: 'Archived',
}

export function statusLabels(locale: Locale) {
  return locale === 'en' ? englishStatuses : statuses
}

export type Evidence = { description: string; reference: string; quantity: string }
export type Obligation = {
  description: string
  dueDate: string | null
  quantity: string
  unit: string
  evidence: Evidence[]
}
export type Rights = {
  holder: string
  document: string
  uses: string
  territory: string
  startDate: string
  endDate: string
}
export type ContractData = {
  status: keyof typeof statuses
  responsible: string | null
  dueDate: string | null
  agreementType: string | null
  obligations: Obligation[]
  rights: Rights[]
}
export type Contract = {
  id: string
  opportunityId: string
  offerVersion: { id: string; number: number; createdAt: string; interestConfirmedAt: string; terms: OfferDraft }
  version: number
  savedAt: string
  legalReview: 'pending'
  data: Omit<ContractData, 'obligations'> & {
    obligations: (Obligation & { verified: string; unverified: string })[]
  }
}

const api = '/api/v1/contracts'

export class ContractError extends Error {
  status: number

  constructor(status: number) {
    super(status === 401 ? 'Conectează-te pentru a gestiona contractul.'
      : status === 403 ? 'Ai nevoie de acces la contractele unei organizații.'
      : status === 409 ? 'Verifică oferta și versiunea curentă înainte de a încerca din nou.'
      : status === 422 ? 'Verifică valorile, perioadele și referințele distincte ale dovezilor.'
      : status === 413 ? 'Datele sunt prea ample. Scurtează descrierile și referințele.'
      : 'Contractul nu a putut fi deschis sau salvat. Încearcă din nou.')
    this.status = status
  }
}

export async function contractRequest(path: string, payload?: object, signal?: AbortSignal): Promise<Contract> {
  const response = await fetch(api + path, {
    method: payload === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    signal,
  })
  if (!response.ok) throw new ContractError(response.status)
  return response.json() as Promise<Contract>
}

// Keep errors language-independent while visible. Never render a server error body.
export function errorMessage(failure: unknown, locale: Locale = 'ro') {
  if (!(failure instanceof ContractError)) return locale === 'ro'
    ? 'Conexiunea a eșuat. Încearcă din nou.' : 'Connection failed. Try again.'
  if (locale === 'ro') return failure.message
  switch (failure.status) {
    case 401: return 'Sign in to manage this contract.'
    case 403: return 'You need access to your organization’s contracts.'
    case 409: return 'Check the offer and the current version before trying again.'
    case 422: return 'Check amounts, dates and unique evidence references.'
    case 413: return 'The record is too large. Shorten descriptions and references.'
    default: return 'Could not open or save this contract. Try again.'
  }
}
