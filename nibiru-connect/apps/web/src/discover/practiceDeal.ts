import { validTerms, type DealVersion, type Draft } from '../connect/memberDeals'
import type { ContractKind, DraftInput } from '../connect/contractDraft.mjs'
import { pick, type Language } from './model'
import type { PracticeIdentity } from './practicePartners'

export function openingTerms(demo: PracticeIdentity, lang: Language): Draft {
  const { member, profile } = demo
  const deadline = new Date()
  deadline.setDate(deadline.getDate() + 30)
  return {
    service: member.service, deliverables: pick(lang, profile.pro),
    fee: String(member.feeCents * (profile.key === 'booking' ? 1.2 : .8) / 100),
    deadline: deadline.toISOString().slice(0, 10),
    rights: pick(lang, ['Promovare organică, 30 de zile', 'Organic promotion for 30 days']),
    exclusivity: pick(lang, ['Fără exclusivitate', 'Non-exclusive']),
  }
}

// Each counter is a new, immutable proposal. It never accepts on the user's behalf.
export function practiceRound(demo: PracticeIdentity, draft: Draft, last?: DealVersion): DealVersion[] {
  const terms = validTerms(draft)
  if (!terms || !terms.feeCents) return []
  const version = (last?.version ?? 0) + 1
  const sentAt = new Date().toISOString()
  const asking = last?.terms.feeCents ?? demo.member.feeCents
  const halfway = Math.round((asking + terms.feeCents) / 2)
  const feeCents = demo.profile.key === 'booking' ? Math.max(asking, halfway) : Math.min(asking, halfway)
  return [
    { version, terms, mine: true, sentAt },
    { version: version + 1, terms: { ...terms, feeCents }, mine: false, sentAt },
  ]
}

export function practiceContract(demo: PracticeIdentity, accepted: DealVersion) {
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
  return { input, kind, admin: { number: input.dossierId, a: { name: a + ' · Demo' }, b: { name: b + ' · Demo' } } }
}
