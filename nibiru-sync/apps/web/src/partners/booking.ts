import { calculateDeal, MAX_CENTS, parseCustomers, parseEuroCents } from './economics'
import type { DealOfferDraft } from './Deal'

export const usageTerms = {
  none: 'Nu solicit drepturi de utilizare',
  organic: 'Publicare organică',
  paid30: 'Promovare plătită · 30 de zile',
  paid90: 'Promovare plătită · 90 de zile',
  custom: 'Altă perioadă, de negociat',
} as const

export type BookingPackage = {
  base: string
  usage: keyof typeof usageTerms
  rightsFee: string
  exclusive: boolean
  exclusiveFee: string
}

export const emptyBooking: BookingPackage = {
  base: '', usage: 'none', rightsFee: '', exclusive: false, exclusiveFee: '',
}

// No seeded fee, no automatic commercial rights and no demo multipliers.
// An add-on outside the requested scope costs nothing; a selected add-on
// without a price makes the package a request for a quote, not a partial bid.
export function bookingPrice(input: BookingPackage) {
  const values = [input.base]
  if (input.usage !== 'none') values.push(input.rightsFee)
  if (input.exclusive) values.push(input.exclusiveFee)
  const amounts = values.map(parseEuroCents)
  const invalid = amounts.some((amount, index) => amount === null && values[index].trim() !== '')
  const subtotalCents = amounts.reduce<number>((sum, amount) => sum + (amount ?? 0), 0)
  const overLimit = subtotalCents > MAX_CENTS
  const incomplete = amounts.includes(null)
  const totalCents = incomplete || overLimit ? null : subtotalCents
  const knownCents = !invalid && amounts.some(amount => amount !== null) ? subtotalCents : null
  return { invalid, overLimit, knownCents, totalCents }
}

// The organizer is the payer in a booking. Use the same break-even logic as
// the sponsor calculator, with one combined line for all incidental costs.
export function bookingScenario(totalCents: number | null, expenses: string, margin: string, customers: string) {
  const result = calculateDeal({
    cashCents: totalCents, organizerCostCents: null, organizerTargetCents: null,
    organizerSavingsCents: null, sponsorActivationCents: parseEuroCents(expenses),
    sponsorProductCostCents: 0, marginCents: parseEuroCents(margin),
    payingCustomers: parseCustomers(customers),
  })
  const { sponsorTotalCents: costCents, sponsorNetCents: netCents, breakEvenCustomers, breakEvenImpossible } = result
  const roi = costCents !== null && costCents > 0 && netCents !== null ? netCents / costCents : null
  return { costCents, netCents, roi, breakEvenCustomers, breakEvenImpossible }
}

export function bookingTerms(input: BookingPackage, format: string, notes: string) {
  return [
    format && 'Format propus: ' + format + '.',
    notes.trim(),
    input.usage !== 'none' && 'Drepturi solicitate: ' + usageTerms[input.usage] + '.',
    input.exclusive && 'Exclusivitate de categorie solicitată. Categoria și perioada rămân de negociat.',
  ].filter(Boolean).join('\n') || 'Detalii de stabilit împreună.'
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
