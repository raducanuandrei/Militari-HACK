/** Integer eurocents throughout, to keep range and break-even comparisons exact. */
export const MAX_CENTS = 1_000_000_000
export const MAX_CUSTOMERS = 1_000_000

export type DealInputs = {
  cashCents: number | null
  organizerCostCents: number | null
  organizerTargetCents: number | null
  organizerSavingsCents: number | null
  sponsorActivationCents: number | null
  sponsorProductCostCents: number | null
  marginCents: number | null
  /** Additional paying customers caused by the activation, not all attributed sales. */
  payingCustomers: number | null
}

export type DealResult = {
  organizerMinCents: number | null
  organizerNetCents: number | null
  sponsorMaxCents: number | null
  sponsorTotalCents: number | null
  sponsorNetCents: number | null
  breakEvenCustomers: number | null
  breakEvenImpossible: boolean
  gapCents: number | null
  range: 'unknown' | 'agreement' | 'gap'
  proposedFits: boolean | null
}

export function parseEuroCents(raw: string): number | null {
  const value = raw.trim()
  if (!/^\d{1,8}(?:[.,]\d{1,2})?$/.test(value)) return null
  const [whole, fraction = ''] = value.split(/[.,]/)
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  return cents <= MAX_CENTS ? cents : null
}

export function parseCustomers(raw: string): number | null {
  const value = raw.trim()
  if (!/^\d{1,7}$/.test(value)) return null
  const customers = Number(value)
  return customers <= MAX_CUSTOMERS ? customers : null
}

const known = (value: number | null, max: number): value is number =>
  value !== null && Number.isSafeInteger(value) && value >= 0 && value <= max
const money = (value: number | null) => known(value, MAX_CENTS) ? value : null

export function payerCosts(cashCents: number | null, activationCents: number | null, productCents: number | null) {
  const cash = money(cashCents)
  const activationCost = money(activationCents)
  const productCost = money(productCents)
  const sponsorNonCash = activationCost !== null && productCost !== null ? activationCost + productCost : null
  const sponsorTotalCents = cash !== null && sponsorNonCash !== null ? cash + sponsorNonCash : null
  return { cash, sponsorNonCash, sponsorTotalCents }
}

/** Cost may include all three separate cost lines. Only ROI is a ratio, not money. */
export function incrementalResults(
  investmentCents: number | null, marginCents: number | null,
  incrementalCustomers: number | null, revenuePerCustomerCents: number | null,
) {
  const costCents = known(investmentCents, 3 * MAX_CENTS) ? investmentCents : null
  const customers = known(incrementalCustomers, MAX_CUSTOMERS) ? incrementalCustomers : null
  const margin = money(marginCents)
  const total = (unitCents: number | null) =>
    customers !== null && unitCents !== null ? customers * unitCents : null
  const contributionCents = total(margin)
  const revenueCents = total(money(revenuePerCustomerCents))
  const netCents = contributionCents !== null && costCents !== null ? contributionCents - costCents : null
  const roi = costCents !== null && costCents > 0 && netCents !== null ? netCents / costCents : null
  const breakEvenCustomers = costCents === 0 ? 0
    : costCents !== null && margin !== null && margin > 0 ? Math.ceil(costCents / margin) : null
  const breakEvenImpossible = costCents !== null && costCents > 0 && margin === 0
  return { costCents, contributionCents, revenueCents, netCents, roi, breakEvenCustomers, breakEvenImpossible }
}

/** Reuse the deal's total investment for either payment direction. */
export function scenarioEconomics(result: Pick<DealResult, 'sponsorTotalCents'>, margin: string, customers: string, revenuePerCustomer = '') {
  return incrementalResults(
    result.sponsorTotalCents, parseEuroCents(margin), parseCustomers(customers), parseEuroCents(revenuePerCustomer),
  )
}

export function calculateDeal(input: DealInputs): DealResult {
  const { cash, sponsorNonCash, sponsorTotalCents } =
    payerCosts(input.cashCents, input.sponsorActivationCents, input.sponsorProductCostCents)
  const organizerCost = money(input.organizerCostCents)
  const organizerTarget = money(input.organizerTargetCents)
  const organizerSavings = money(input.organizerSavingsCents)
  const organizerMinCents = organizerCost !== null && organizerTarget !== null && organizerSavings !== null
    ? Math.max(0, organizerCost + organizerTarget - organizerSavings) : null
  const organizerNetCents = cash !== null && organizerCost !== null && organizerSavings !== null
    ? cash + organizerSavings - organizerCost : null
  const { contributionCents, netCents: sponsorNetCents, breakEvenCustomers, breakEvenImpossible } =
    incrementalResults(sponsorTotalCents, input.marginCents, input.payingCustomers, null)
  const sponsorMaxCents = contributionCents !== null && sponsorNonCash !== null ? contributionCents - sponsorNonCash : null
  const gapCents = organizerMinCents !== null && sponsorMaxCents !== null
    ? Math.max(0, organizerMinCents - sponsorMaxCents) : null
  const range = gapCents === null ? 'unknown' : gapCents === 0 ? 'agreement' : 'gap'
  const proposedFits = cash !== null && organizerMinCents !== null && sponsorMaxCents !== null
    ? cash >= organizerMinCents && cash <= sponsorMaxCents : null
  return { organizerMinCents, organizerNetCents, sponsorMaxCents, sponsorTotalCents, sponsorNetCents, breakEvenCustomers, breakEvenImpossible, gapCents, range, proposedFits }
}
