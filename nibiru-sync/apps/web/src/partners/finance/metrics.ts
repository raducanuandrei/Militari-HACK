import { incrementalResults, parseEuroCents } from '../economics'
import type { FinanceSummary } from './model'

/**
 * One measurement scope, with incrementality established by the source.
 * The application currently has no verified sales feed. Neither an attributed
 * customer count, a scenario, nor a manual ledger entry supplies this evidence.
 */
export type Measurement = Pick<FinanceSummary, 'opportunityId' | 'revision' | 'payer' | 'payee'> & {
  currency: string
  source: string
  status: 'verified' | 'unverified'
  investmentCents: number | null
  incrementalCustomers: number | null
  marginCents: number | null
  revenuePerCustomerCents: number | null
}

export function financeMetrics(emv: string, measurement?: Measurement) {
  const verified = measurement?.status === 'verified' && measurement.currency === 'EUR'
    && measurement.source.trim() && measurement.opportunityId.trim()
    && Number.isSafeInteger(measurement.revision) && measurement.revision > 0
    && measurement.payer !== measurement.payee
  const measured = verified ? incrementalResults(
    measurement.investmentCents, measurement.marginCents,
    measurement.incrementalCustomers, measurement.revenuePerCustomerCents,
  ) : null
  return {
    emvCents: parseEuroCents(emv),
    measuredRevenueCents: measured?.revenueCents ?? null,
    measuredContributionCents: measured?.contributionCents ?? null,
    measuredRoi: measured?.roi ?? null,
  }
}
