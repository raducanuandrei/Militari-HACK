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

export function calculateDeal(input: DealInputs): DealResult {
  const cash = money(input.cashCents)
  const organizerCost = money(input.organizerCostCents)
  const organizerTarget = money(input.organizerTargetCents)
  const organizerSavings = money(input.organizerSavingsCents)
  const activationCost = money(input.sponsorActivationCents)
  const productCost = money(input.sponsorProductCostCents)
  const margin = money(input.marginCents)
  const customers = known(input.payingCustomers, MAX_CUSTOMERS) ? input.payingCustomers : null
  const organizerMinCents = organizerCost !== null && organizerTarget !== null && organizerSavings !== null
    ? Math.max(0, organizerCost + organizerTarget - organizerSavings) : null
  const organizerNetCents = cash !== null && organizerCost !== null && organizerSavings !== null
    ? cash + organizerSavings - organizerCost : null
  const sponsorNonCash = activationCost !== null && productCost !== null ? activationCost + productCost : null
  const sponsorTotalCents = cash !== null && sponsorNonCash !== null ? cash + sponsorNonCash : null
  const revenue = customers !== null && margin !== null ? customers * margin : null
  const sponsorMaxCents = revenue !== null && sponsorNonCash !== null ? revenue - sponsorNonCash : null
  const sponsorNetCents = revenue !== null && sponsorTotalCents !== null ? revenue - sponsorTotalCents : null
  const breakEvenCustomers = sponsorTotalCents === 0 ? 0
    : sponsorTotalCents !== null && margin !== null && margin > 0 ? Math.ceil(sponsorTotalCents / margin) : null
  const breakEvenImpossible = sponsorTotalCents !== null && sponsorTotalCents > 0 && margin === 0
  const gapCents = organizerMinCents !== null && sponsorMaxCents !== null
    ? Math.max(0, organizerMinCents - sponsorMaxCents) : null
  const range = gapCents === null ? 'unknown' : gapCents === 0 ? 'agreement' : 'gap'
  const proposedFits = cash !== null && organizerMinCents !== null && sponsorMaxCents !== null
    ? cash >= organizerMinCents && cash <= sponsorMaxCents : null
  return { organizerMinCents, organizerNetCents, sponsorMaxCents, sponsorTotalCents, sponsorNetCents, breakEvenCustomers, breakEvenImpossible, gapCents, range, proposedFits }
}
