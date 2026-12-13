import type { Role } from '../data/demo/profiles'
import type { Moment, MomentFormat } from '../engine/types'
import { catalogAngle, type MatchFilters } from './catalogAngles'
import { objectives as intents } from '../personalization/model'
import { catalogEnglish } from './catalogEnglish'
import { interestsByKind, type Partner } from './matchData'
import { categories, pick, type Language, type MemberRole, type Pair } from './model'
import { optionLabel } from './options'

export type CollaborationDraft = { to: string; subject: string; message: string }
export type { MatchFilters } from './catalogAngles'

// No extraction from websites, notes, profile fields, tips or model output.
export function isInbox(value: string) {
  return value.length <= 254 && !value.startsWith('.') && !value.includes('.@') && !value.includes('..')
    && /^[a-zA-Z0-9._+-]{1,64}@[a-zA-Z0-9]+(?:[.-][a-zA-Z0-9]+)*\.[a-zA-Z]{2,63}$/.test(value)
}

export function mailto({ to, subject, message }: CollaborationDraft) {
  const address = to.trim()
  if ((address && !isInbox(address)) || /\p{Cc}/u.test(subject)) return null
  return 'mailto:' + address + '?subject=' + encodeURIComponent(subject) +
    '&body=' + encodeURIComponent(message.replace(/\r?\n/g, '\r\n'))
}

// Display names are editable. Never copy a contact, currency or multiline brief
// embedded in one into a draft. The user can fill missing names in the editor.
function label(value: string | undefined, lang: Language, fallback: Pair) {
  const name = value?.trim()
  return name && /^[\p{L}\p{M}\p{N} &.'’!()-]{1,80}$/u.test(name)
    && !/(?:\d[ ().-]*){4}|\b(?:buget|budget|EUR|RON|USD|lei|https?|www)\b|\w\.[a-z]{2,}$/i.test(name)
    ? name : pick(lang, fallback)
}

const objectives = new Map<string, Pair>([
  ['Expunere', ['să facem proiectul cunoscut unui public nou', 'to introduce the project to a new audience']],
  ['Clienți noi', ['să îi încurajăm pe participanți să încerce oferta', 'to help potential customers try the offer']],
  ['Finanțare', ['să găsim un partener care să susțină proiectul', 'to find a sponsor for the project']],
  ['Produse și servicii', ['să oferim participanților o experiență practică', 'to give participants a hands-on experience']],
])

function idea(role: MemberRole, specialty: string): Pair {
  if (role === 'artist') {
    if (specialty.includes('stand-up')) return ['un moment de stand-up pe o temă aleasă de public', 'a stand-up segment on a topic chosen by the audience']
    if (specialty.includes('DJ')) return ['un set în care publicul alege piesa de final', 'a DJ set where the audience picks the closing track']
    return ['un moment live urmat de o scurtă discuție cu publicul', 'a live performance followed by a short audience Q&A']
  }
  if (role === 'creator') {
    if (specialty.includes('rețete')) return ['un atelier de gătit filmat pas cu pas', 'a cooking workshop filmed as a step-by-step guide']
    if (/fitness|antrenamente|alergare/.test(specialty)) return ['o încălzire ghidată și un clip cu exercițiile pentru acasă', 'a guided warm-up and a video of the exercises to try at home']
    return ['un clip scurt pornind de la o întrebare a comunității', 'a short video built around a question from the community']
  }
  if (specialty.includes('hidratare')) return ['un punct de hidratare la intrare, cu recipiente reutilizabile', 'a refill point at the entrance with reusable bottles']
  if (specialty.includes('alimentar')) return ['o degustare la care participanții votează combinația preferată', 'a tasting where visitors vote for their favourite pairing']
  if (/sportiv/.test(specialty)) return ['o zonă în care participanții pot testa echipamentele pe un traseu scurt', 'a trial area where visitors can test equipment on a short course']
  return ['o demonstrație urmată de o discuție cu echipa voastră', 'a hands-on demo followed by a Q&A with your team']
}

const senderHint: Pair = ['[numele echipei]', '[your team name]']
const partnerHint: Pair = ['[numele partenerului]', '[partner name]']

function compose(lang: Language, from: string, partner: string, topic: string, reason: string, proposal: Pair, to = ''): CollaborationDraft {
  return {
    to,
    subject: pick(lang, ['Propunere de colaborare cu ', 'Collaboration with ']) + partner + ' · ' + topic,
    message: pick(lang, [
      'Bună ziua,\n\nVă scriu din partea ' + from + ' despre o posibilă colaborare cu ' + partner + '. ' + reason +
        '\n\nAm putea organiza împreună ' + proposal[0] + '.\n\nAveți timp să discutăm ideea săptămâna viitoare?\n\nMulțumesc!',
      'Hello,\n\nI’m writing on behalf of ' + from + ' about a possible collaboration with ' + partner + '. ' + reason +
        '\n\nOne idea we could try together is ' + proposal[1] + '.\n\nWould you have time to discuss this next week?\n\nThank you!',
    ]),
  }
}

const artistIdeas = new Map<string, Pair>([
  ['brand_artist_ambassador', ['un portret video despre procesul creativ, ca prim pas către un parteneriat de imagine', 'a portrait of the creative process as a first step towards an ambassador partnership']],
  ['artist_costage', ['un concert cu un moment comun la final', 'a shared bill with a joint finale']],
  ['artist_feature', ['o sesiune de studio pentru o piesă comună', 'a studio session to write a track together']],
  ['creator_music_content', ['un interviu video despre povestea unei piese', 'a video interview about the story behind a track']],
  ['creator_soundtrack', ['un fragment de muzică originală pentru coloana sonoră', 'an original piece for the soundtrack']],
  ['find_headliner', ['un concert în calitate de cap de afiș', 'a headline performance']],
])

export function matchDraft(row: Partner, filters: MatchFilters, lang: Language, publicSender?: string): CollaborationDraft {
  const { role, goal, genre, intent, requesterRole } = filters
  // Only an explicitly published alias may identify the sender. Private
  // onboarding names, free-form brief, city and budgets never go into email.
  const sender = label(publicSender, lang, ['', ''])
  const partner = label(row.name, lang, partnerHint)
  const approved = row.catalogKey === row.id && !row.live && !row.grounded && !row.demo ? row.approvedCollaborationEmail : undefined
  const to = approved && isInbox(approved) ? approved : ''
  const category = categories.find(([name]) => name === filters.category)
  const focus = interestsByKind[role].includes(genre) ? optionLabel(lang, genre) : ''
  const topic = [category && pick(lang, category), focus].filter(Boolean).join(' · ')
  const angle = catalogAngle(row, filters, lang)
  const from = sender ? pick(lang, [`Vă scriu din partea ${sender}. `, `I’m writing on behalf of ${sender}. `]) : ''
  const context = topic ? ' · ' + topic : ''
  if (angle) {
    return {
      to, subject: partner + ' · ' + angle.aim + context,
      message: pick(lang, [
        `Bună ziua,

${from}${angle.fact} Pornind de aici, am o idee pentru ${angle.aim} cu ${partner}: ${angle.idea}.

${angle.check} ${angle.question}

Mulțumesc!`,
        `Hello,

${from}${angle.fact} That gave me an idea for ${angle.aim} with ${partner}: ${angle.idea}.

${angle.check} ${angle.question}

Thank you!`,
      ]),
    }
  }

  // Existing artist precedents and controlled filter labels only. Never copy
  // arbitrary API snippets (including generated reports) into an external draft.
  const sameRole = intent && Object.hasOwn(intents, intent) && intents[intent].role === requesterRole
    && intents[intent].target === role && intents[intent].goal === goal
  const fact = row.catalogKey && !row.live && !row.demo && !row.grounded ? row.evidence[0]?.detail : undefined
  const precedent = fact && catalogEnglish.has(fact) ? (lang === 'ro' ? fact : catalogEnglish.get(fact)) + ' ' : ''
  const specialty = row.catalogKey && catalogEnglish.has(row.category) ? row.category : ''
  const proposal = pick(lang, (sameRole && artistIdeas.get(intent!)) || idea(role, specialty))
  const objective = pick(lang, objectives.get(goal) ?? ['să implicăm publicul', 'to involve the audience'])
  return {
    to,
    subject: pick(lang, ['Propunere de colaborare cu ', 'Collaboration with ']) + partner + context,
    message: pick(lang, [
      `Bună ziua,

${from}${precedent}Ne dorim ${objective}.

Am putea pregăti împreună cu ${partner} ${proposal}? Ce condiții și ce calendar ar presupune acest format?

Mulțumesc!`,
      `Hello,

${from}${precedent}We want ${objective}.

Could we work with ${partner} on ${proposal}? What terms and timeline would that involve?

Thank you!`,
    ]),
  }
}

const formats: Record<MomentFormat, Pair> = {
  backstage_reel: ['un Reel din culise despre pregătirile pentru spectacol', 'a backstage Reel about preparing for the show'],
  stage_moment: ['o secvență vizuală dedicată brandului în timpul show-ului', 'a branded visual sequence during the show'],
  tiktok_creator: ['un jurnal TikTok al serii, de la intrare până la ultimul set', 'a TikTok diary of the night, from arrival to the last set'],
  sampling_zone: ['o zonă de testare a produsului lângă bar, înainte de începerea setului', 'a product sampling area by the bar before the set starts'],
  instagram_reel: ['un Reel cu reacțiile participanților la apus', 'an Instagram Reel capturing audience reactions at sunset'],
  dj_drop: ['o scurtă mențiune a brandului între două piese', 'a brief brand mention between two tracks'],
}

export function demoDraft(lang: Language, role: Role, brandName: string, moment: Moment, talent?: string) {
  const brand = label(brandName, lang, role === 'Brand' ? senderHint : partnerHint)
  const artist = label(talent, lang, role === 'Artist' ? senderHint : partnerHint)
  const from = role === 'Brand' ? brand : role === 'Artist' ? artist : moment.eventName
  const partner = role === 'Brand' ? artist : brand
  const date = new Intl.DateTimeFormat(lang === 'ro' ? 'ro-RO' : 'en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  }).format(new Date(moment.date))
  const reason = pick(lang, [
    'Evenimentul ' + moment.eventName + ' din ' + moment.city + ', pe ' + date + ', se încadrează în perioada campaniei.',
    moment.eventName + ' in ' + moment.city + ' on ' + date + ' falls within the campaign window.',
  ])
  return compose(lang, from, partner, moment.eventName, reason, formats[moment.format])
}
