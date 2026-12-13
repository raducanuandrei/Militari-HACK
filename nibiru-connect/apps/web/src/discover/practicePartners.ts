import type { AccountRole, Target } from '../personalization/model'
import type { Partner } from './matchData'
import { normalize, pick, type Language, type Pair } from './model'

// A sample deliberately has no viewer, member ID, revision or contact address.
// Only this fixed directory can create it. Never upgrade data from the network.
type Sample = {
  key: string; name: string; target: Target; feeCents: number; image: string
  category: Pair; service: Pair; pro: Pair; con: Pair
}

const lineUp: Sample = {
  key: 'mira', name: 'Mira Stelar', target: 'artist', feeCents: 150_000,
  image: 'synq-editorial-stage.webp',
  category: ['Artist solo · pop', 'Solo artist · Pop'],
  service: ['Concert de 45 de minute', '45-minute live set'],
  pro: ['Setul de 45 de minute include un bis și o probă de sunet înainte de deschiderea porților.',
    'The 45-minute slot includes an encore and a soundcheck before doors open.'],
  con: ['Transportul și cazarea pentru două persoane se negociază separat.',
    'Travel and accommodation for two are negotiated separately.'],
}
const booking: Sample = {
  key: 'booking', name: 'Atlas Parc', target: 'festival', feeCents: 120_000,
  image: 'festival.png', category: ['Festival · artiști în deschidere', 'Festival · Opening acts'],
  service: ['Deschidere pe scena secundară', 'Second-stage opening slot'],
  pro: ['Festivalul oferă un onorariu pentru 30 de minute în deschidere, cu sonorizare și inginer de sunet.',
    'The festival pays for a 30-minute opening set and supplies a PA and sound engineer.'],
  con: ['Proba de sunet durează doar 15 minute. Transportul nu este inclus.',
    'Soundcheck is limited to 15 minutes. Travel is not included.'],
}
const samples: Sample[] = [lineUp, {
  key: 'atlas', name: 'Atlas Parc', target: 'festival', feeCents: 180_000,
  image: 'festival.png', category: ['Festival · activare', 'Festival · Brand activation'],
  service: ['Stand la festival timp de două zile', 'Two-day festival booth'],
  pro: ['Standul de 4 m² este lângă intrare. Pachetul include curent și două acreditări.',
    'A 4 m² booth by the entrance, with power and two staff passes included.'],
  con: ['Brandul acoperă amenajarea și personalul pentru ambele zile.',
    'The brand covers setup and staffing for both days.'],
}, {
  key: 'noct', name: 'Noct Vale', target: 'artist', feeCents: 90_000,
  image: 'synq-editorial-console.webp', category: ['DJ · house', 'DJ · House'],
  service: ['Set de DJ de 60 de minute', '60-minute DJ set'],
  pro: ['Un set house de o oră acoperă schimbarea de scenă și include un intro personalizat.',
    'An hour of house music covers a stage changeover and includes a custom intro.'],
  con: ['Organizatorul trebuie să asigure două playere și un mixer compatibil.',
    'The organiser supplies two decks and a compatible mixer.'],
}, {
  key: 'riva', name: 'Riva Works', target: 'brand', feeCents: 250_000,
  image: 'synq-editorial-console.webp', category: ['Brand · tehnologie', 'Brand · Technology'],
  service: ['Campanie comună de 30 de zile', '30-day co-marketing campaign'],
  pro: ['Două newslettere către clienții existenți și o pagină comună pentru înscrieri.',
    'Two newsletters to existing customers and a shared sign-up page.'],
  con: ['Bugetul de promovare plătită nu este inclus.', 'Paid media is not included.'],
}, {
  key: 'pixel', name: 'Studio Pixel', target: 'creator', feeCents: 80_000,
  image: 'synq-editorial-stage.webp', category: ['Creator · video', 'Creator · Video'],
  service: ['Două Reels și trei Stories', 'Two Reels and three Stories'],
  pro: ['Filmarea și montajul includ două Reels, trei Stories și o rundă de modificări.',
    'Shoot and edit includes two Reels, three Stories and one round of revisions.'],
  con: ['Utilizarea în reclame cere un acord separat.', 'Reuse in ads requires a separate agreement.'],
}]

export type PracticeIdentity = {
  local: true; target: Target; requester?: AccountRole; profile: Sample
  member: { name: string; service: string; feeCents: number }
}
export type PracticePartner = Partner & { demo: PracticeIdentity }

export function practicePartner(profile: Sample, lang: Language, requester?: AccountRole): PracticePartner {
  const { name, target, feeCents } = profile
  const service = pick(lang, profile.service)
  const member = { name, service, feeCents }
  return {
    id: 'sample:' + profile.key, demo: { local: true, profile, requester, target, member },
    name, category: pick(lang, profile.category), costEur: feeCents / 100, fit: null, risk: null,
    portrait: { url: import.meta.env.BASE_URL + profile.image, creditUrl: '', credit: '' },
    pros: [pick(lang, profile.pro)], cons: [pick(lang, profile.con)], rationale: service, activation: service,
    evidence: [], contactUrl: '', website: '',
  }
}

export function practicePartners(lang: Language, target?: Target | '', query = '', requester?: AccountRole) {
  return samples.filter(item => !target || item.target === target)
    .map(item => practicePartner(item.target === 'festival' && requester === 'artist' ? booking : item, lang, requester))
    .filter(row => normalize([row.name, row.category, row.rationale, 'Demo'].join(' ')).includes(normalize(query)))
}

// Keep the original ranking and all organic results, and never leak a sample ID
// into the next page's excludeIds. The two acts do not crowd each other out.
export function includePractice(rows: Partner[], target: Target, lang: Language, requester?: AccountRole, artistType = '', genre = '') {
  const demos = practicePartners(lang, target, '', requester).filter(row => !rows.some(item => item.id === row.id))
  if (target === 'artist' && (artistType === 'dj' || !artistType && /^(house|electronică|techno)$/i.test(genre))) demos.reverse()
  if (!demos.length || !rows.length) return [...demos, ...rows]
  return [demos[0], ...rows.slice(0, 3), ...demos.slice(1), ...rows.slice(3)]
}
