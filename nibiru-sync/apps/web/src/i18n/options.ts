import { messages, type Locale } from './messages'

// Backend and static catalog filters still use the RO text as their wire value.
// Translate labels only. Pass a coded option's original label, not its code.
const english = new Map<string, string>([
  ['Muzică și festivaluri', 'Music & festivals'],
  ['Sport și fitness', 'Sports & fitness'],
  ['Business și tehnologie', 'Business & technology'],
  ['Cultură și comunitate', 'Culture & community'],
  [messages.ro['goal.awareness'], messages.en['goal.awareness']],
  [messages.ro['goal.customers'], messages.en['goal.customers']],
  [messages.ro['goal.funding'], messages.en['goal.funding']],
  [messages.ro['goal.inKind'], messages.en['goal.inKind']],

  ['Orice tip', 'Any type'],
  ['Artist solo', 'Solo artist'],
  ['Trupă', 'Band'],
  ['Comediant', 'Comedian'],
  ['Folclor', 'Folk'],
  ['Electronică', 'Electronic'],
  ['Muzică clasică', 'Classical'],
  ['Muzică populară', 'Traditional music'],

  ['Hidratare', 'Hydration'],
  ['Băuturi', 'Beverages'],
  ['Retail alimentar', 'Grocery retail'],
  ['Plăți', 'Payments'],
  ['Servicii financiare', 'Financial services'],
  ['Tehnologie', 'Technology'],
  ['Echipament sportiv', 'Sports equipment'],
  ['Transport și turism', 'Transport & tourism'],
  ['Gastronomie', 'Food & drink'],
  ['Alergare', 'Running'],
  ['Antreprenoriat', 'Entrepreneurship'],
  ['Cultură', 'Culture'],

  ['România', 'Romania'],
  ['Regatul Unit', 'United Kingdom'],
  ['Statele Unite', 'United States'],
  ['Franța', 'France'],
  ['Germania', 'Germany'],
  ['Țările de Jos', 'Netherlands'],
  ['Spania', 'Spain'],
  ['Italia', 'Italy'],
  ['Belgia', 'Belgium'],

  ['7 zile', '7 days'],
  ['30 de zile', '30 days'],
  ['90 de zile', '90 days'],
  ['Produse sau mostre', 'Products or samples'],
  ['Spațiu la eveniment', 'Event space'],
  ['Promovare', 'Promotion'],
  ['Expertiză sau conținut', 'Expertise or content'],
  ['Buget', 'Budget'],
  ['Încă nu știu', 'Not sure yet'],
])

export function optionLabel(locale: Locale, label: string): string {
  return locale === 'en' ? english.get(label) ?? label : label
}

/** For unkeyed RO catalog lists only. Do not translate IDs, names or drafts. */
export function localizedOptions(locale: Locale, choices: readonly string[]) {
  return choices.map(value => ({ value, label: optionLabel(locale, value) }))
}
