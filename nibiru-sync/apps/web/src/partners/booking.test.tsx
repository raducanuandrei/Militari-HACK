import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import Deal from './Deal'
import { bookingDraft, bookingPrice, bookingScenario, bookingTerms, emptyBooking, type BookingPackage } from './booking'
import { blankBrief } from './discoveryModel'

const sample: BookingPackage = { base: '3000', usage: 'paid90', rightsFee: '1050', exclusive: true, exclusiveFee: '450' }
const collaborator = { name: 'Test', category: '', website: '', rationale: '', activation: 'Propunere', evidence: [] }
const make = (values: BookingPackage) => bookingDraft(values, 'Festival', 'Test', 'Propunere', bookingTerms(values, 'Concert', 'Probă de sunet'))

describe('Booking packages for artists and creators', () => {
  it('distinguishes a request for a quote from a zero offer and never bids a partial fee', () => {
    expect(make(emptyBooking)?.cashAmount).toBeNull()
    expect(bookingPrice(emptyBooking).knownCents).toBeNull()
    expect(bookingPrice({ ...sample, rightsFee: '' })).toMatchObject({ knownCents: 345_000, totalCents: null })
    expect(make({ ...emptyBooking, base: '0' })?.cashAmount).toBe(0)
    for (const key of ['base', 'rightsFee', 'exclusiveFee']) expect(make({ ...sample, [key]: '' })?.cashAmount).toBeNull()
    expect(make({ ...sample, rightsFee: '0' })?.cashAmount).toBe(3450)
    expect(make({ ...sample, usage: 'none', exclusive: false })?.cashAmount).toBe(3000)
  })
  it('exports only the requested terms and total, not private costs, rights fees or a fake confirmation', () => {
    expect(make(sample)).toEqual({
      title: 'Festival', partnerName: 'Test', cashAmount: 4500, cashPayer: 'organizer', activation: 'Propunere',
      deliverables: 'Format propus: Concert.\nProbă de sunet\nDrepturi solicitate: Promovare plătită · 90 de zile.\nExclusivitate de categorie solicitată. Categoria și perioada rămân de negociat.',
    })
    expect(bookingTerms(emptyBooking, '', '')).toBe('Detalii de stabilit împreună.')
  })
  it('keeps cents exact, respects the offer cap and never truncates an appended clause', () => {
    expect(make({ ...sample, base: '0,1', rightsFee: '0.2', exclusiveFee: '0,03' })?.cashAmount).toBe(0.33)
    expect(make({ ...sample, rightsFee: '-300' })).toBeNull()
    expect(make({ ...sample, base: '10000000' })).toBeNull()
    expect(make({ ...emptyBooking, base: '10000000' })?.cashAmount).toBe(10_000_000)
    expect(bookingDraft(sample, 'Test', 'Artist', 'Show', bookingTerms(sample, 'Concert', 'a'.repeat(999)))).toBeNull()
  })
  it('calculates only explicit customer scenarios, including losses and rounded-up thresholds', () => {
    const { totalCents } = bookingPrice(sample)
    expect(bookingScenario(totalCents, '', '10', '500').roi).toBeNull()
    expect(bookingScenario(totalCents, '0', '10', '500')).toMatchObject({
      costCents: 450_000, breakEvenCustomers: 450, netCents: 50_000, roi: 1 / 9,
    })
    expect(bookingScenario(totalCents, '0,01', '10', '')).toMatchObject({
      breakEvenCustomers: 451, netCents: null, roi: null,
    })
    expect(bookingScenario(totalCents, '10', '0', '500')).toMatchObject({ breakEvenImpossible: true, roi: -1 })
    expect(bookingScenario(0, '0', '10', '500').roi).toBeNull()
    expect(bookingScenario(null, '0', '10', '500').costCents).toBeNull()
  })
  it('keeps preview read-only and the sponsor route separate', () => {
    const render = (kind: 'creator'|'artist'|'brand', readOnly = true) => renderToStaticMarkup(
      <Deal brief={{ ...blankBrief, targetKind: kind }} partner={collaborator} onBack={() => {}} onOffer={() => {}} readOnly={readOnly}/>)
    expect(render('artist')).toContain('Concert')
    expect(render('creator')).toContain('Clip scurt')
    expect(render('creator')).not.toContain('Pregătește oferta')
    expect(render('creator', false)).toContain('Pregătește oferta')
    expect(render('brand')).toContain('Zona de acord')
    expect(render('brand')).not.toContain('Total propus partenerului')
  })
})
