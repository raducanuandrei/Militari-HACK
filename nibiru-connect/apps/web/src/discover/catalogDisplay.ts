import type { Language as Locale } from './model'
import { catalogAngle, type MatchFilters } from './catalogAngles'
import { demoPartner } from './demoData'
import { optionLabel } from './options'
import { catalogEnglish } from './catalogEnglish'
import type { Partner } from './matchData'

// These are server/Pages templates, not statements or rates from a partner.
// Keep the original data for scoring, matching, outreach and saved drafts.
const reasons = new Map([
  ['Preferințele alese nu sunt documentate în acest profil.', 'This profile does not document your selected preferences.'],
  ['Niciunul dintre genurile alese nu e documentat aici.', 'None of your selected genres are documented here.'],
  ['Genul ales nu este documentat în acest profil.', 'This profile does not document the selected genre.'],
  ['Precedent în orașul ales.', 'Previous work in your chosen city.'],
  ['Nu avem un precedent local pentru orașul ales.', 'No documented example in your chosen city.'],
  ['Merită explorat pentru expunere. Condițiile se confirmă direct.', 'A potential fit for raising awareness. Confirm terms directly.'],
  ['Merită explorat pentru atragere de clienți noi. Condițiile se confirmă direct.', 'A potential fit for reaching new customers. Confirm terms directly.'],
  ['Merită explorat pentru parteneriat cu buget. Condițiile se confirmă direct.', 'A potential fit for funding. Confirm terms directly.'],
  ['Merită explorat pentru parteneriat în produse sau servicii. Condițiile se confirmă direct.', 'A potential fit for an in-kind partnership. Confirm terms directly.'],
  ['Confirmă dacă obiectivul tău intră în tipul de colaborări acceptat.', 'Ask whether the partner takes on projects with this goal.'],
  ['Nu avem informații despre suprapunerea publicului.', 'Audience overlap is unknown.'],
  ['Canalul de colaborare trebuie confirmat.', 'Confirm how to reach the partner.'],
  ['Disponibilitate neconfirmată.', 'Availability unconfirmed.'],
  ['Costul nu este confirmat.', 'Cost unconfirmed.'],
])

// Audience and contribution tokens come from the catalog's normalised tags.
const tags = new Map(Object.entries({
  alergare: 'running', alergatori: 'runners', anduranta: 'endurance', antrenament: 'training',
  antreprenori: 'entrepreneurs', antreprenoriat: 'entrepreneurship', arene: 'arenas',
  atelier: 'workshop', ateliere: 'workshops', baschet: 'basketball', bilete: 'tickets',
  ciclism: 'cycling', cod: 'code', comedie: 'comedy', comunitate: 'community',
  conectivitate: 'connectivity', culinar: 'culinary', cultura: 'culture', cursa: 'race',
  degustare: 'tasting', divertisment: 'entertainment', electronica: 'electronic',
  familie: 'family', folclor: 'folk', fondatori: 'founders', fotbal: 'football',
  gastronomie: 'food', gatit: 'cooking', hidratare: 'hydration', imm: 'SMEs',
  investitii: 'investment', jocuri: 'games', mancare: 'food', maraton: 'marathon',
  moda: 'fashion', muzica: 'music', plati: 'payments', premii: 'prizes',
  producatori: 'producers', produse: 'products', promovare: 'promotion', public: 'audience',
  retete: 'recipes', scena: 'stage', semimaraton: 'half marathon', simfonic: 'symphonic',
  spatiu: 'space', spectacol: 'show', sportivi: 'athletes', tehnologie: 'technology',
  turism: 'tourism', umor: 'comedy',
}))

function englishReason(value: string) {
  const known = reasons.get(value) ?? catalogEnglish.get(value)
  if (known) return known
  const year = /^Precedent din (20\d{2}); cere condițiile actuale\.$/.exec(value)
  if (year) return 'Example from ' + year[1] + '. Ask for current terms.'
  const date = /^Disponibilitate neconfirmată pentru (\d{2})\.(\d{2})\.(\d{4})\.$/.exec(value)
  if (date) return 'Availability unconfirmed for ' + date[1] + '/' + date[2] + '/' + date[3] + '.'
  const budget = /^Încadrarea în bugetul de (\d+(?:[.\s]\d{3})*(?:,\d+)?) € nu este confirmată\.$/.exec(value)
  if (budget) {
    // API uses spaces for thousands and the Pages catalog uses dots.
    const amount = budget[1].replace(/[.\s]/g, '').replace(',', '.')
    return 'Fit with your €' + Number(amount).toLocaleString('en-GB') + ' budget is unconfirmed.'
  }
  const filters = /^(Gen sau format comun|Interes comun): (.+)\.$/.exec(value)
  if (filters) return (filters[1] === 'Interes comun' ? 'Shared interest: ' : 'Matching genre or format: ') +
    filters[2].split(', ').map(label => optionLabel('en', label)).join(', ') + '.'
  const topics = /^(Teme comune cu (?:evenimentul|proiectul)|Ai o contribuție relevantă): (.+)\.$/.exec(value)
  if (topics) return (topics[1].startsWith('Teme') ? 'Shared themes: ' : 'Relevant contribution: ') +
    topics[2].split(', ').map(label => tags.get(label) ?? label).join(', ') + '.'
  return value
}

export function displayCredit(credit: string, locale: Locale) {
  if (locale !== 'en') return credit
  return credit.replace(/^Arhivă 2010 · /, 'Archive 2010 · ').replace(/^(Archive 2010 · )?Foto: /, '$1Photo: ')
    .replace(/^Siglă: /, 'Logo: ').replace(' · sursă Wikimedia Commons', ' · source: Wikimedia Commons')
    .replace(' · domeniu public (siglă)', ' · public domain (logo)').replace('DJ Project în concert', 'DJ Project in concert')
}

/** Display only. Never change identity, URLs, scores, quoted prices or LIVE prose. */
export function catalogDisplay(raw: Partner, locale: Locale, filters?: MatchFilters): Partner & { briefSummary?: string } {
  const partner = translatePartner(raw, locale)
  const angle = filters && catalogAngle(raw, filters, locale)
  if (!angle) return partner
  // Keep the scorer's location, format, cost and availability caveats.
  const remaining = partner.cons.filter((_, index) =>
    raw.cons[index] !== 'Confirmă dacă obiectivul tău intră în tipul de colaborări acceptat.')
  return { ...partner, briefSummary: angle.summary, cons: [angle.tradeOff, ...remaining] }
}

function translatePartner(partner: Partner, locale: Locale): Partner {
  if (partner.demo) return demoPartner(partner.demo, locale)
  if (locale !== 'en' || partner.live) return partner
  const translate = (line: string) => catalogEnglish.get(line) ?? line
  const pros = partner.pros.map(englishReason)
  const evidence = partner.evidence.map(item => ({
    ...item, title: translate(item.title), detail: translate(item.detail),
  }))
  const summary = partner.evidence[0]?.detail
  const generated = summary && partner.rationale === [summary, ...partner.pros.slice(1)].join(' ')
  return {
    ...partner, evidence, pros, cons: partner.cons.map(englishReason),
    activation: translate(partner.activation), category: translate(partner.category),
    rationale: generated ? [evidence[0].detail, ...pros.slice(1)].join(' ') : translate(partner.rationale),
  }
}
