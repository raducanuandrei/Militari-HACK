import { eur, termsToDraft, validTerms, type DealVersion, type Draft } from '../connect/memberDeals'
import type { ContractKind, DraftInput } from '../connect/contractDraft.mjs'
import { accountRoles, type AccountRole } from '../personalization/model'
import { pick, type Language } from './model'
import { practicePartners, type PracticeIdentity } from './practicePartners'

export const paymentOptions = ['', '0', '30', '50'] as const
type Addenda = { advance: string; changes: string }
export type PracticeDraft = Draft & Addenda
export type PracticeVersion = DealVersion & Addenda
export type PracticeMessage = { mine: boolean; text: string; offer?: number }
export type PracticeSession = {
  requester?: AccountRole; updatedAt?: string; messages: PracticeMessage[]
  versions: PracticeVersion[]; acceptedVersion?: number; attachment?: string
}

export function openingTerms(demo: PracticeIdentity, lang: Language): PracticeDraft {
  const { member, profile } = demo
  const deadline = new Date()
  deadline.setDate(deadline.getDate() + 30)
  return {
    service: member.service, deliverables: pick(lang, profile.pro),
    fee: String(member.feeCents * (profile.key === 'booking' ? 1.2 : .8) / 100),
    deadline: deadline.toISOString().slice(0, 10),
    rights: pick(lang, ['Promovare organică, 30 de zile', 'Organic promotion for 30 days']),
    exclusivity: pick(lang, ['Fără exclusivitate', 'Non-exclusive']),
    advance: '', changes: '',
  }
}

export function editPractice(version: PracticeVersion): PracticeDraft {
  return { ...termsToDraft(version.terms), advance: version.advance, changes: version.changes }
}

export function paymentSchedule(version: PracticeVersion, lang: Language) {
  if (!version.advance) return ''
  const total = version.terms.feeCents
  const advance = Math.round(total * Number(version.advance) / 100)
  const balance = eur(total - advance, lang) + pick(lang, [' la livrare', ' on delivery'])
  return !advance ? balance : version.advance + pick(lang, ['% avans', '% upfront']) + ' (' + eur(advance, lang) + ') · ' + balance
}

export function validPractice(draft: PracticeDraft) {
  const terms = validTerms(draft)
  return terms?.feeCents && paymentOptions.some(option => option === draft.advance) && draft.changes.length <= 500 ? terms : null
}

// Each counter is a new, immutable proposal. It never accepts on the user's behalf.
export function practiceRound(demo: PracticeIdentity, draft: PracticeDraft, last?: PracticeVersion): PracticeVersion[] {
  const terms = validPractice(draft)
  if (!terms) return []
  const version = (last?.version ?? 0) + 1
  const details = { sentAt: new Date().toISOString(), advance: draft.advance, changes: draft.changes.trim() }
  const asking = last?.terms.feeCents ?? demo.member.feeCents
  const halfway = Math.round((asking + terms.feeCents) / 2)
  const feeCents = demo.profile.key === 'booking' ? Math.max(asking, halfway) : Math.min(asking, halfway)
  return [
    { ...details, version, terms, mine: true },
    { ...details, version: version + 1, terms: { ...terms, feeCents }, mine: false },
  ]
}

export function practiceHasHistory(demo: PracticeIdentity) {
  return demo.profile.key === 'mira'
}

export function initialPractice(demo: PracticeIdentity, lang: Language): PracticeSession {
  const { member, profile, requester } = demo
  const t = (ro: string, en: string) => lang === 'ro' ? ro : en
  if (!practiceHasHistory(demo)) return {
    requester, versions: [], messages: [{ mine: false, text: t('Bună!', 'Hi!') + ' ' + member.service + ' · ' + eur(member.feeCents, lang) + '. ' + pick(lang, profile.pro) }],
  }
  const [offer, counter] = practiceRound(demo, {
    ...openingTerms(demo, lang), fee: '1300', advance: '0',
    rights: t('Clip de 30 s pe Instagram și TikTok, fără reclame, 30 de zile', '30s clip on Instagram and TikTok, organic only, 30 days'),
    changes: t('O reprogramare cu minimum 7 zile înainte. Transport separat.', 'One reschedule with 7 days’ notice. Travel billed separately.'),
  })
  return {
    requester, versions: [offer, { ...counter, advance: '30' }],
    messages: [
      { mine: true, text: t('Salut, Mira! Am vrea un set de 45 de minute și un clip din concert. Includem și bisul?', 'Hi Mira! We’d like a 45-minute set and a live clip. Can we include an encore?') },
      { mine: false, text: t('Da, includ bisul și proba de sunet. Tariful meu e 1.500 €, fără transport.', 'Yes, I can include the encore and soundcheck. My rate is €1,500 plus travel.') },
      { mine: true, offer: 1, text: t('Putem oferi 1.300 € și folosim clipul doar organic, 30 de zile.', 'We can offer €1,300 and use the clip for organic posts only, for 30 days.') },
      { mine: false, offer: 2, text: t('Pot coborî la 1.400 € cu 30% avans. Restul la livrare. Cum ți se pare?', 'I can do €1,400 with 30% upfront and the balance on delivery. How does that sound?') },
    ],
  }
}

export function practiceContract(demo: PracticeIdentity, accepted: PracticeVersion) {
  const input: DraftInput = {
    dossierId: 'DEMO-' + demo.profile.key, threadId: 'sample:' + demo.profile.key,
    acceptedVersion: accepted.version, versions: [{
      version: accepted.version, terms: { ...accepted.terms, service: '[DEMO] ' + accepted.terms.service },
    }],
  }
  const artistFestival = demo.target === 'artist' && (!demo.requester || demo.requester === 'festival')
  const booking = demo.profile.key === 'booking'
  const kind: ContractKind = artistFestival || booking ? 'artist-festival' : 'brand-' + demo.target as ContractKind
  const a = artistFestival ? demo.member.name : booking ? 'Mira Stelar' : demo.target === 'brand' ? 'Clair Studio' : 'Riva Works'
  const b = artistFestival ? 'Atlas Parc' : demo.member.name
  return { input, kind, admin: { number: input.dossierId, a: { name: a + ' · Demo' }, b: { name: b + ' · Demo' } },
    payment: paymentSchedule(accepted, 'ro'), changes: accepted.changes }
}

// These are disposable conversations, not server-side members or Connect threads.
// sessionStorage survives reloads but cannot merge another viewer's inbox or tabs.
function sessionKey(viewerId: string, demo: PracticeIdentity) {
  return 'synq:practice:v1:' + encodeURIComponent(viewerId) + ':' + demo.profile.key
}

export function savePractice(viewerId: string | undefined, demo: PracticeIdentity, session: PracticeSession | null) {
  if (!viewerId) return false
  try {
    const key = sessionKey(viewerId, demo)
    if (session) sessionStorage.setItem(key, JSON.stringify(session))
    else sessionStorage.removeItem(key)
    return true
  } catch { return false }
}

export function readPractice(viewerId: string | undefined, demo: PracticeIdentity): PracticeSession | undefined {
  if (!viewerId) return
  try {
    const raw = sessionStorage.getItem(sessionKey(viewerId, demo))
    if (!raw) return
    const session: PracticeSession = JSON.parse(raw)
    const { versions, messages, acceptedVersion, attachment, requester, updatedAt } = session
    if (!updatedAt || !Number.isFinite(Date.parse(updatedAt)) || (requester && !Object.hasOwn(accountRoles, requester))
      || !Array.isArray(messages) || !messages.length || !messages.every(m => typeof m.text === 'string' && typeof m.mine === 'boolean')
      || !Array.isArray(versions) || versions.length % 2 !== 0 || !versions.every((v, i) => v.version === i + 1 && v.mine === (i % 2 === 0)
        && typeof v.changes === 'string' && Number.isSafeInteger(v.terms.feeCents) && validPractice(editPractice(v)))
      || (acceptedVersion !== undefined && (!versions.length || acceptedVersion !== versions.length))
      || (attachment !== undefined && (!acceptedVersion || attachment !== 'DEMO-' + demo.profile.key + '-v' + acceptedVersion))) return
    return session
  } catch { return }
}

type PracticeEntry = { demo: PracticeIdentity; preview: string; updatedAt?: string; status: 'chat' | 'counter' | 'accepted' | 'draft' }
export function practiceInbox(viewerId: string | undefined, lang: Language): PracticeEntry[] {
  const entries: PracticeEntry[] = []
  const profiles = [...practicePartners(lang), ...practicePartners(lang, 'festival', '', 'artist')]
  for (const { demo } of profiles) {
    const saved = readPractice(viewerId, demo)
    if (!saved && !practiceHasHistory(demo)) continue
    const session = saved ?? initialPractice(demo, lang)
    const latest = session.versions.at(-1)
    const label = session.attachment ? pick(lang, ['Ciornă de contract', 'Contract draft']) : pick(lang, ['Ofertă acceptată', 'Accepted offer'])
    entries.push({
      demo: { ...demo, requester: session.requester },
      preview: session.acceptedVersion && latest ? label + ' v' + latest.version + ' · ' + eur(latest.terms.feeCents, lang) : session.messages.at(-1)!.text,
      status: session.attachment ? 'draft' : session.acceptedVersion ? 'accepted' : latest ? 'counter' : 'chat',
      updatedAt: session.updatedAt,
    })
  }
  return entries.sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))
}
