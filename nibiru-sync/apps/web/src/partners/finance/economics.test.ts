import { describe, expect, it } from 'vitest'
import { demoDataset } from '../../data/demo/dataset'
import { quote } from '../../engine/pricing'
import { bookingDraft, bookingPrice, bookingScenario, emptyBooking, priceLines, type BookingPackage } from '../booking'
import { calculateDeal, scenarioEconomics } from '../economics'
import { financeMetrics, type Measurement } from './metrics'

const fees: BookingPackage = {
  base: '3000', usage: 'paid90', rightsFee: '1050', exclusive: true, exclusiveFee: '450',
}

describe('opportunity pricing', () => {
  it('uses the pricing engine breakdown and matches an explicitly priced offer in cents', () => {
    const opening = demoDataset.moments.find(m => m.id === 'm-a-opening-sampling')!
    const breakdown = quote(opening, 'paid90', true)
    const price = bookingPrice(breakdown)
    expect(price).toMatchObject({
      baseCents: 300_000, rightsCents: 105_000, exclusivityCents: 45_000, otherCents: 0, totalCents: 450_000,
    })
    expect(bookingPrice(fees)).toEqual(price)
    expect(priceLines('3000', '1050', '450', '0')).toEqual(price)
    expect(bookingPrice({ ...breakdown, totalEur: 1 })).toMatchObject({ invalid: true, totalCents: null })
    expect(bookingScenario(price.totalCents, '0', '10', '')).toMatchObject({
      breakEvenCustomers: 450, revenueCents: null, contributionCents: null, roi: null,
    })
  })

  it('adds other fees to the bid in integer cents but keeps payer expenses private', () => {
    const input = { ...fees, base: '0,1', rightsFee: '0.20', exclusiveFee: '0,03', otherFee: '0.04' }
    const price = bookingPrice(input)
    expect(price).toMatchObject({ baseCents: 10, rightsCents: 20, exclusivityCents: 3, otherCents: 4, totalCents: 37 })
    expect(bookingScenario(price.totalCents, '0.05', '0,1', '5', '0.99')).toMatchObject({
      costCents: 42, breakEvenCustomers: 5, revenueCents: 495, contributionCents: 50, netCents: 8,
    })
    expect(bookingDraft(input, 'Event', 'Artist', 'Live', 'Show')).toEqual({
      title: 'Event', partnerName: 'Artist', cashAmount: 0.37, cashPayer: 'organizer', activation: 'Live', deliverables: 'Show',
    })
  })

  it('distinguishes unrequested, unknown, free, invalid and over-limit costs', () => {
    expect(priceLines('3000', '1050', '450', '')).toMatchObject({ otherCents: null, totalCents: null })
    expect(bookingPrice(emptyBooking)).toMatchObject({ knownCents: null, otherCents: 0, totalCents: null })
    expect(bookingPrice({ ...fees, otherFee: '' })).toMatchObject({ knownCents: 450_000, otherCents: null, totalCents: null })
    expect(bookingPrice({ ...fees, otherFee: '0' }).totalCents).toBe(450_000)
    expect(bookingPrice({ ...fees, otherFee: '0.001' })).toMatchObject({ invalid: true, totalCents: null })
    expect(bookingPrice({ ...fees, otherFee: '10000000' })).toMatchObject({ overLimit: true, totalCents: null })
  })
})

const measured: Measurement = {
  opportunityId: 'A', revision: 1, currency: 'EUR', payer: 'organizer', payee: 'partner',
  status: 'verified', source: 'controlled sales lift study', investmentCents: 450_000,
  incrementalCustomers: 360, marginCents: 1_000, revenuePerCustomerCents: 2_500,
}

describe('financial outcomes', () => {
  it('keeps projected sales, contribution, profit and ROI distinct in both payer directions', () => {
    const result = calculateDeal({
      cashCents: 400_000, sponsorActivationCents: 40_000, sponsorProductCostCents: 10_000,
      organizerCostCents: null, organizerTargetCents: null, organizerSavingsCents: null,
      marginCents: 1_000, payingCustomers: 500,
    })
    const scenario = scenarioEconomics(result, '10', '500', '25')
    expect(scenario).toEqual(bookingScenario(450_000, '0', '10', '500', '25'))
    expect(scenario).toMatchObject({
      costCents: 450_000, revenueCents: 1_250_000, contributionCents: 500_000,
      netCents: 50_000, roi: 1 / 9, breakEvenCustomers: 450,
    })
    expect(financeMetrics('9999')).toEqual({
      emvCents: 999_900, measuredRevenueCents: null, measuredContributionCents: null, measuredRoi: null,
    })
    expect(financeMetrics('9999', measured)).toEqual({
      emvCents: 999_900, measuredRevenueCents: 900_000, measuredContributionCents: 360_000, measuredRoi: -0.2,
    })
    expect(financeMetrics('', measured)).toEqual({ ...financeMetrics('9999', measured), emvCents: null })
  })

  it('does not need a sales price for break-even or invent a margin from revenue', () => {
    expect(bookingScenario(450_000, '0', '10', '500').revenueCents).toBeNull()
    expect(bookingScenario(450_000, '0', '', '500', '25')).toMatchObject({
      revenueCents: 1_250_000, contributionCents: null, breakEvenCustomers: null, roi: null,
    })
    expect(bookingScenario(450_000, '', '10', '500', '25')).toMatchObject({ costCents: null, roi: null })
  })

  it('does not count attributed customers as incremental or calculate ROI without a verified cost', () => {
    const attributedOnly = { ...measured, incrementalCustomers: null, attributedCustomers: 800 }
    expect(financeMetrics('', attributedOnly)).toEqual({
      emvCents: null, measuredRevenueCents: null, measuredContributionCents: null, measuredRoi: null,
    })
    expect(financeMetrics('', { ...measured, incrementalCustomers: 0 }).measuredRoi).toBe(-1)
    for (const investmentCents of [null, 0, 0.5, -1]) {
      expect(financeMetrics('', { ...measured, investmentCents }).measuredRoi).toBeNull()
    }
    expect(financeMetrics('', { ...measured, marginCents: null }).measuredRoi).toBeNull()
  })

  it('rejects unverified, unsourced, unscoped or foreign-currency measurements', () => {
    for (const override of [{ status: 'unverified' as const }, { source: ' ' }, { currency: 'USD' }, { revision: 0 }, { opportunityId: '' }]) {
      expect(financeMetrics('125', { ...measured, ...override })).toEqual(financeMetrics('125'))
    }
  })
})
