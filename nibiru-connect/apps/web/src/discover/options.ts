import type { Language } from './model'

// Backend and static catalog filters still use the RO text as their wire value.
// Translate labels only. Pass a coded option's original label, not its code.
const english = new Map<string, string>([
  ['Muzică și festivaluri', 'Music & festivals'],
  ['Sport și fitness', 'Sports & fitness'],
  ['Business și tehnologie', 'Business & technology'],
  ['Cultură și comunitate', 'Culture & community'],
  ['Expunere', 'Brand awareness'],
  ['Clienți noi', 'New customers'],
  ['Finanțare', 'Funding'],
  ['Produse și servicii', 'Products and services'],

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

export function optionLabel(locale: Language, label: string): string {
  return locale === 'en' ? english.get(label) ?? label : label
}
