import type { Sources } from '../sources'

// Synthetic records, available only through the explicit preview action.
const partners = [
  { id: 'a', name: 'Studio A' }, { id: 'b', name: 'Studio B' }, { id: 'c', name: 'Studio C' },
]
const base = {
  campaignId: 'live', partnerId: 'a', day: '2026-06-08', version: 1,
  updatedAt: '2026-06-09T14:00:00Z', source: 'Review', status: 'verified', format: 'Video',
} as const
export const example: Sources = {
  mode: 'preview', organizationId: 'DEMO',
  campaigns: [
    { id: 'live', name: 'Live Sessions', partners, from: '2026-06-01', to: '2026-06-30' },
    { id: 'tour', name: 'Summer Tour', partners, from: '2026-07-01', to: '2026-07-31' },
  ],
  obligations: [
    { ...base, id: 'D1', reference: 'V1 @ 00:17' },
    { ...base, id: 'D1', version: 2, reference: 'V1 @ 00:19', updatedAt: '2026-06-10T18:00:00Z' },
    { ...base, id: 'D2', reference: 'V2 @ 01:32', day: '2026-06-22', updatedAt: '2026-06-23T12:15:00Z' },
    { ...base, id: 'D3', partnerId: 'b', reference: 'V3 @ 01:00' },
    { ...base, id: 'D4', partnerId: 'c', reference: null, status: 'pending' },
  ],
  finance: [
    { ...base, id: 'P1', kind: 'expense', status: 'paid', centsEUR: 45000, source: 'Ledger', reference: 'INV-01' },
    { ...base, id: 'P2', kind: 'expense', status: 'estimated', centsEUR: 20000, source: 'Plan', reference: 'PLAN-02' },
    { ...base, id: 'C1', kind: 'order', method: 'code', status: 'attributed', source: 'POS', reference: 'REF-01' },
    { ...base, id: 'C2', kind: 'order', method: 'utm', status: 'attributed', partnerId: 'b', source: 'CRM', reference: 'REF-02' },
  ],
}
