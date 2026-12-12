import type { Role } from '../data/demo/profiles'
import type { Moment, MomentFormat } from '../engine/types'
import { catalogEnglish } from './catalogEnglish'
import { interestsByKind, type Partner } from './matchData'
import { categories, pick, type Language, type MemberRole, type Pair } from './model'
import { optionLabel } from './options'

export type CollaborationDraft = { to: string; subject: string; message: string }
export type MatchFilters = { role: MemberRole; goal: string; category: string; genre: string }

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
    return ['un jurnal video al evenimentului, pornind de la întrebările participanților', 'a video diary of the event built around questions from attendees']
  }
  if (specialty.includes('hidratare')) return ['un punct de hidratare la intrare, cu recipiente reutilizabile', 'a refill point at the entrance with reusable bottles']
  if (specialty.includes('alimentar')) return ['o degustare la care participanții votează combinația preferată', 'a tasting where visitors vote for their favourite pairing']
  if (/sportiv/.test(specialty)) return ['o zonă în care participanții pot testa echipamentele pe un traseu scurt', 'a trial area where visitors can test equipment on a short course']
  return ['o demonstrație la stand, urmată de o sesiune de întrebări cu echipa voastră', 'a hands-on demo followed by a Q&A with your team']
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

export function matchDraft(row: Partner, filters: MatchFilters, lang: Language, publicSender?: string) {
  const { role, goal, genre } = filters
  const project = pick(lang, categories.find(([name]) => name === filters.category) ?? ['evenimente', 'events'])
  const objective = pick(lang, objectives.get(goal) ?? ['să implicăm publicul', 'to involve the audience'])
  const partner = label(row.name, lang, partnerHint)
  const approved = row.catalogKey === row.id && !row.live ? row.approvedCollaborationEmail : undefined
  // Use only reviewed catalog specialties, or the user's explicit interest in a
  // live search. An interest is a request, never proof the recipient offers it.
  const bilingual = ['Artist · pop', 'Artist · trap', 'Artist · stand-up', 'Artist · festival hip-hop / trap']
  const specialty = row.catalogKey && (catalogEnglish.has(row.category) || bilingual.includes(row.category)) ? row.category : ''
  const focus = interestsByKind[role].includes(genre) ? optionLabel(lang, genre) : ''
  const topic = focus ? project + ' · ' + focus : project
  const field = (lang === 'ro' ? specialty : catalogEnglish.get(specialty) ?? specialty).split(' · ').at(-1)?.toLowerCase()
  const reason = pick(lang, [
    'Pregătim un proiect în zona „' + topic + '” și vrem ' + objective + '.' +
      (field ? ' Ne-a atras atenția activitatea voastră în domeniul „' + field + '”.' : ''),
    'For our ' + topic.toLowerCase() + ' project, we want ' + objective + '.' +
      (field ? ' Your work in ' + field + ' caught our attention.' : ''),
  ])
  return compose(lang, label(publicSender, lang, senderHint), partner, topic, reason, idea(role, specialty),
    approved && isInbox(approved) ? approved : '')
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
