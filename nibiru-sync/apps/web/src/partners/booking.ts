import type { Locale } from '../i18n/locale'
import type { PriceBreakdown } from '../engine/types'
import { MAX_CENTS, parseEuroCents, payerCosts, scenarioEconomics } from './economics'
import type { DealOfferDraft } from './Deal'
import type { Breakdown } from './finance/model'

export const usageTerms = {
  none: 'Nu solicit drepturi de utilizare',
  organic: 'Publicare organică',
  paid30: 'Promovare plătită · 30 de zile',
  paid90: 'Promovare plătită · 90 de zile',
  custom: 'Altă perioadă, de negociat',
} as const

const englishUsage: Record<keyof typeof usageTerms, string> = {
  none: 'No usage rights requested',
  organic: 'Organic posting',
  paid30: 'Paid promotion · 30 days',
  paid90: 'Paid promotion · 90 days',
  custom: 'Other period, to be negotiated',
}

export function usageOptions(locale: Locale) {
  return locale === 'en' ? englishUsage : usageTerms
}

export type BookingPackage = {
  base: string
  usage: keyof typeof usageTerms
  rightsFee: string
  exclusive: boolean
  exclusiveFee: string
  /** Charge included in the proposed price, never the organizer's private expenses. */
  otherFee?: string
}

export const emptyBooking: BookingPackage = {
  base: '', usage: 'none', rightsFee: '', exclusive: false, exclusiveFee: '',
}

// An add-on outside the requested scope (undefined) costs nothing. An empty
// string denotes an unpriced line: never propose a partial bid.
export function priceLines(base: string, rights: string | undefined, exclusivity: string | undefined, other: string | undefined) {
  const values = [base, rights, exclusivity, other]
  const amounts = values.map(value => value === undefined ? 0 : parseEuroCents(value))
  const [baseCents, rightsCents, exclusivityCents, otherCents] = amounts
  const lines: Breakdown = { baseCents, rightsCents, exclusivityCents, otherCents }
  const subtotalCents = amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0)
  const invalid = amounts.some((amount, index) => amount === null && values[index]?.trim() !== '')
  const overLimit = subtotalCents > MAX_CENTS
  const totalCents = invalid || amounts.includes(null) || overLimit ? null : subtotalCents
  // An unrequested add-on isn't evidence that any price has been entered.
  const priced = amounts.some((amount, i) => values[i] !== undefined && amount !== null)
  const knownCents = !invalid && priced ? subtotalCents : null
  return { ...lines, invalid, overLimit, knownCents, totalCents }
}

export function bookingPrice(input: BookingPackage | PriceBreakdown) {
  // Accept engine.quote() output directly when a priced Moment exists. Never
  // infer a live booking's fees from the demo rights multipliers.
  if ('baseEur' in input) {
    const price = priceLines(String(input.baseEur), String(input.rightsEur), String(input.exclusivityEur), undefined)
    if (parseEuroCents(String(input.totalEur)) !== price.totalCents) {
      return { ...price, invalid: true, knownCents: null, totalCents: null }
    }
    return price
  }
  return priceLines(input.base, input.usage === 'none' ? undefined : input.rightsFee,
    input.exclusive ? input.exclusiveFee : undefined, input.otherFee)
}

// The organizer is the payer in a booking. Use the same break-even logic as
// the sponsor calculator, with one combined line for all incidental costs.
export function bookingScenario(totalCents: number | null, expenses: string, margin: string, customers: string, revenuePerCustomer = '') {
  const costs = payerCosts(totalCents, parseEuroCents(expenses), 0)
  return scenarioEconomics(costs, margin, customers, revenuePerCustomer)
}

export function bookingTerms(input: BookingPackage, format: string, notes: string, locale: Locale = 'ro') {
  const en = locale === 'en'
  return [
    format && (en ? 'Proposed format: ' : 'Format propus: ') + format + '.',
    notes.trim(),
    input.usage !== 'none' && (en ? 'Requested rights: ' : 'Drepturi solicitate: ') + usageOptions(locale)[input.usage] + '.',
    input.exclusive && (en ? 'Category exclusivity requested. The category and period are open to negotiation.'
      : 'Exclusivitate de categorie solicitată. Categoria și perioada rămân de negociat.'),
  ].filter(Boolean).join('\n') || (en ? 'Details to be agreed together.' : 'Detalii de stabilit împreună.')
}

// Keep internal assumptions out of the public, versioned six-field offer.
export function bookingDraft(input: BookingPackage, title: string, name: string, activation: string, terms: string): DealOfferDraft | null {
  const { invalid, overLimit, totalCents } = bookingPrice(input)
  if (invalid || overLimit || !activation.trim() || !terms.trim() || terms.length > 1000 || activation.length > 1000) return null
  return {
    title: title.trim().slice(0, 120), partnerName: name.trim().slice(0, 120),
    cashAmount: totalCents === null ? null : totalCents / 100, cashPayer: 'organizer',
    activation: activation.trim(), deliverables: terms.trim(),
  }
}
