// Canonical public fields used by the existing Finance module.
export type OfferDraft = {
  title: string
  partnerName: string
  cashAmount: number | null
  cashPayer?: 'organizer' | 'partner'
  activation: string
  deliverables: string
}
