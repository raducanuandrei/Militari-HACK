import { describe, expect, it } from 'vitest'
import { calculateDeal, MAX_CENTS, MAX_CUSTOMERS, parseCustomers, parseEuroCents, type DealInputs } from './economics'

const empty: DealInputs = {
  cashCents: null, organizerCostCents: null, organizerTargetCents: null, organizerSavingsCents: null,
  sponsorActivationCents: null, sponsorProductCostCents: null, marginCents: null, payingCustomers: null,
}
const caseA: DealInputs = {
  cashCents: 150_000, organizerCostCents: 80_000, organizerTargetCents: 40_000, organizerSavingsCents: 20_000,
  sponsorActivationCents: 35_000, sponsorProductCostCents: 15_000, marginCents: 2500, payingCustomers: 100,
}

describe('deal assumptions', () => {
  it('distinguishes an empty amount from explicit zero and parses RO and EN decimals', () => {
    expect(['', ' ', '0', '0,00', ' 12,5 ', '12.52'].map(parseEuroCents)).toEqual([null, null, 0, 0, 1250, 1252])
  })
  it('rejects negative values and ambiguous or non-decimal syntax', () => {
    expect(['-1', '1e3', '1.001', '8,001', '3 000', 'NaN', 'Infinity', '0x245', '3,', '€100'].map(parseEuroCents)).toEqual(Array(10).fill(null))
  })
  it('caps accepted values and only accepts a whole customer count', () => {
    expect(parseEuroCents('10000000')).toBe(MAX_CENTS)
    expect(parseEuroCents('10000000,01')).toBeNull()
    expect(parseCustomers('1000000')).toBe(MAX_CUSTOMERS)
    expect(['1.0', '1,0', '10.5', '-1', '1000001'].map(parseCustomers)).toEqual(Array(5).fill(null))
  })
})

describe('agreement zone', () => {
  it('can show no financial result until assumptions are supplied', () => {
    expect(calculateDeal(empty)).toMatchObject({ range: 'unknown', breakEvenCustomers: null, organizerMinCents: null, sponsorMaxCents: null, proposedFits: null })
  })
  it('uses the cash and genuine avoided cost for organizer net, and net sales margin for sponsor', () => {
    expect(calculateDeal(caseA)).toEqual({
      organizerMinCents: 100_000, organizerNetCents: 90_000, sponsorMaxCents: 200_000, sponsorTotalCents: 200_000,
      sponsorNetCents: 50_000, breakEvenCustomers: 80, breakEvenImpossible: false, gapCents: 0, range: 'agreement', proposedFits: true,
    })
  })
  it('calculates the break-even threshold without a customer forecast and rounds up', () => {
    expect(calculateDeal({ ...caseA, cashCents: 150_001, payingCustomers: null })).toMatchObject({ breakEvenCustomers: 81, sponsorMaxCents: null, range: 'unknown' })
  })
  it('independently handles an unknown product cost versus explicitly zero products', () => {
    expect(calculateDeal({ ...caseA, sponsorProductCostCents: null }).breakEvenCustomers).toBeNull()
    expect(calculateDeal({ ...caseA, sponsorProductCostCents: 0 }).breakEvenCustomers).toBe(74)
  })
  it('reports the amount the parties are apart and keeps the negative cap visible to logic', () => {
    expect(calculateDeal({ ...caseA, payingCustomers: 0 })).toMatchObject({ sponsorMaxCents: -50_000, gapCents: 150_000, range: 'gap', proposedFits: false })
  })
  it('a free offer still misses a negative sponsor cap even if organizer costs are covered', () => {
    expect(calculateDeal({ ...caseA, cashCents: 0, organizerSavingsCents: 200_000, payingCustomers: 0 })).toMatchObject({ organizerMinCents: 0, sponsorMaxCents: -50_000, gapCents: 50_000, range: 'gap', proposedFits: false })
  })
  it('marks a price outside a valid zone as not fitting the parties', () => {
    expect(calculateDeal({ ...caseA, cashCents: 200_001 })).toMatchObject({ range: 'agreement', proposedFits: false })
    expect(calculateDeal({ ...caseA, cashCents: 200_000 }).proposedFits).toBe(true)
  })
  it('handles zero margin and zero investment explicitly', () => {
    expect(calculateDeal({ ...caseA, marginCents: 0 })).toMatchObject({ breakEvenCustomers: null, breakEvenImpossible: true })
    expect(calculateDeal({ ...empty, cashCents: 0, sponsorActivationCents: 0, sponsorProductCostCents: 0 })).toMatchObject({ breakEvenCustomers: 0, breakEvenImpossible: false })
  })
  it('does not silently treat malformed inputs as amounts', () => {
    expect(calculateDeal({ ...caseA, organizerSavingsCents: -1 }).organizerMinCents).toBeNull()
    expect(calculateDeal({ ...caseA, payingCustomers: Infinity }).sponsorMaxCents).toBeNull()
    expect(calculateDeal({ ...caseA, sponsorActivationCents: 1.234 }).sponsorTotalCents).toBeNull()
  })
})
