import type { OfferDraft } from '../Offer'

/** Only these public Connect fields may leave the internal owner draft. */
export function publicTerms(draft: OfferDraft): OfferDraft {
  return {
    title: draft.title,
    partnerName: draft.partnerName,
    cashAmount: draft.cashAmount,
    ...(draft.cashPayer ? { cashPayer: draft.cashPayer } : {}),
    activation: draft.activation.trim(),
    deliverables: draft.deliverables.trim(),
  }
}

/** Partner offers settle in EUR. The owner token is a capability, never ledger data. */
export type Party = NonNullable<OfferDraft['cashPayer']>
export type Breakdown = {
  baseCents: number | null
  rightsCents: number | null
  exclusivityCents: number | null
  otherCents: number | null
}

type ManualEntry = { amountCents: number; currency: 'EUR'; reference: string }
type RecordedEntry = { revision: number; recordedAt: string; source: 'manual' }
export type PaymentInput = ManualEntry & { paidOn: string }
export type Payment = PaymentInput & RecordedEntry & { status: 'recorded' }
export type AgreementInput = ManualEntry & { confirmedOn: string; confirmedExternally: true }
export type Agreement = Omit<AgreementInput, 'confirmedExternally'> & RecordedEntry & { status: 'confirmed' }

/**
 * Owner-only projection. Amounts inherit the opportunity, direction, currency and
 * offer revision from this envelope; entries retain their own origin revision.
 * null is unknown, never an implicit amount of zero.
 */
export type FinanceSummary = {
  opportunityId: string
  revision: number
  currency: 'EUR'
  payer: Party
  payee: Party
  proposedCents: number | null
  proposalSource: 'offer'
  proposalStatus: 'proposed'
  breakdown: Breakdown | null
  committedCents: number | null
  committedSource: 'manual' | null
  committedStatus: 'confirmed' | null
  committedRevision: number | null
  agreement: Agreement | null
  recordedCents: number | null
  recordedStatus: 'recorded' | null
  payments: Payment[]
  outstandingCents: number | null
  outstandingSource: 'calculated' | null
  outstandingStatus: 'estimated' | null
}
