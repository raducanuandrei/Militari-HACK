import { rosterFor, profiles, type Role } from '../data/demo/profiles'
import { evaluate } from '../engine/rules'
import { buildProposal, type Proposal } from '../engine/proposal'
import type { Brief } from '../engine/types'
import type { Campaign } from '../hub/model'

export const phases = [
  'Discovered',
  'Contacted',
  'Awaiting Response',
  'In Negotiation',
  'Proposal Sent',
  'Counteroffer Received',
  'Accepted',
  'Declined',
] as const
type Phase = (typeof phases)[number]
export type Meeting = { title: string; start: string; minutes: number; url: string; notes: string }
export type Action = {
  kind:
    'message' | 'offer' | 'counter' | 'changes' | 'accept' | 'decline' | 'meeting' | 'attend' | 'file' | 'email'
  text?: string
  rights?: Brief['rights']
  exclusive?: boolean
  meeting?: Meeting
  file?: { name: string; body: string }
  target?: number
  sections?: Proposal['sections']
}
export type Entry = Action & { owner: boolean; at: number; phase: Phase; offer?: Proposal; version?: number }
export type Thread = {
  id: string
  c: Campaign
  role: Role
  partner: string
  ownerName: string
  mine: boolean
  external: boolean
  phase: Phase
  log: Entry[]
  read: number
  otherRead: number
  created: number
}
export function assess(role: Role, b: Brief, id: string) {
  const d = rosterFor(role),
    m = d.moments.find((x) => x.id === id)
  if (!m) throw Error('Activare necunoscută')
  const ev = evaluate(b, m, d.locks, d.talents)
  return {
    status: ev.status,
    p: buildProposal(
      b,
      m,
      ev,
      d.talents.find((t) => t.id === m.talentId),
    ),
  }
}
export function campaign(
  role: Role,
  brief: Brief,
  momentId: string,
  id: string,
  text: string,
  sections?: Proposal['sections'],
): Campaign {
  const { status, p } = assess(role, brief, momentId)
  if (status !== 'ELIGIBLE') throw Error(status)
  return { brief, momentId, id, text, stage: 'Ciornă', proposal: sections ? { ...p, sections } : p }
}
export function create(role: Role, c: Campaign, id: string, external = false, festival = false): Thread {
  const m = c.proposal.moment
  return {
    role,
    c,
    id,
    external,
    partner: role === 'Brand' ? (festival ? m.eventName : m.talent) : c.brief.brandName,
    ownerName: role === 'Brand' ? c.brief.brandName : profiles[role].name,
    mine: true,
    phase: 'Discovered',
    log: [],
    read: 0,
    otherRead: 0,
    created: Date.now(),
  }
}
export const latest = (t: Thread) => t.log.findLast((e) => e.offer)
export const lastMeeting = (t: Thread) => t.log.findLastIndex((e) => e.kind === 'meeting')
export const nameOf = (t: Thread) => (t.mine ? t.partner : t.ownerName)
export function apply(t: Thread, a: Action, owner: boolean): Thread {
  const prev = latest(t),
    k = a.kind,
    index = lastMeeting(t)
  let phase = t.phase,
    c = t.c
  const entry: Entry = { ...a, owner, at: Date.now(), phase }
  const closed = phase === 'Accepted' || phase === 'Declined'
  const incoming = prev && prev.owner !== owner && ['Proposal Sent', 'Counteroffer Received'].includes(phase)
  if ((t.external && k !== 'email') || (!t.external && k === 'email')) throw Error('Canal invalid')
  if (assess(t.role, c.brief, c.momentId).status !== 'ELIGIBLE') throw Error('Condiții neeligibile')
  if (k === 'offer' || k === 'counter') {
    if (
      closed ||
      a.target !== (prev?.version ?? 0) ||
      (k === 'counter' ? !incoming : !!prev && prev.owner !== owner && phase !== 'In Negotiation')
    )
      throw Error('Versiune inactivă')
    const b = {
      ...c.brief,
      rights: a.rights ?? c.brief.rights,
      wantsExclusivity: a.exclusive ?? c.brief.wantsExclusivity,
    }
    const changed = b.rights !== c.brief.rights || b.wantsExclusivity !== c.brief.wantsExclusivity
    const sections = changed ? undefined : (a.sections ?? c.proposal.sections)
    const fresh = campaign(t.role, b, c.momentId, c.id, c.text, sections)
    if (changed) fresh.proposal.sections = revisedSections(c.proposal, fresh.proposal)
    c = { ...fresh, stage: c.stage }
    entry.offer = c.proposal
    entry.version = (prev?.version ?? 0) + 1
    phase = k === 'counter' ? 'Counteroffer Received' : 'Proposal Sent'
  } else if (['accept', 'decline', 'changes'].includes(k)) {
    if (!incoming || a.target !== prev?.version) throw Error('Versiune inactivă')

    phase = k === 'accept' ? 'Accepted' : k === 'decline' ? 'Declined' : 'In Negotiation'
  } else if (k === 'attend') {
    if (
      index < 0 ||
      index !== a.target ||
      t.log[index].owner === owner ||
      t.log.slice(index).some((e) => e.kind === 'attend')
    )
      throw Error('Invitație inactivă')
  } else if (!closed && !prev) {
    phase = !t.log.length ? 'Contacted' : owner ? 'Awaiting Response' : 'In Negotiation'
  }
  entry.phase = phase
  return { ...t, c, phase, log: [...t.log, entry], [owner ? 'read' : 'otherRead']: t.log.length + 1 }
}
export function simulate(t: Thread, a: Action) {
  let next = apply(t, a, true)
  if (a.kind === 'offer') {
    const target = latest(next)!.version!
    next = apply(
      next,
      target === 1
        ? {
            kind: 'changes',
            target,
            text: 'Putem ajusta perioada de utilizare sau exclusivitatea? Așteptăm oferta revizuită.',
          }
        : { kind: 'accept', target, text: 'De acord cu versiunea revizuită.' },
      false,
    )
  }
  if (a.kind === 'meeting' && a.meeting) {
    const prior = lastMeeting(t)
    next =
      prior < 0
        ? apply(
            next,
            {
              kind: 'meeting',
              meeting: { ...a.meeting, start: new Date(Date.parse(a.meeting.start) + 1800000).toISOString() },
              text: 'Putem începe cu 30 de minute mai târziu?',
            },
            false,
          )
        : apply(next, { kind: 'attend', target: next.log.length - 1, text: 'Ora propusă este potrivită.' }, false)
  }
  return next
}
export function seed(role: Role) {
  const b = profiles[role].example.brief
  return rosterFor(role)
    .moments.filter((m) => assess(role, b, m.id).status === 'ELIGIBLE')
    .slice(0, 2)
    .map((m, i) => {
      const c = campaign(role, b, m.id, 'demo-' + m.id, profiles[role].text)
      let t = create(role, c, c.id)
      t = apply(
        t,
        { kind: 'message', text: 'Bună! Putem discuta despre ' + m.title + ' la ' + m.eventName + '?' },
        true,
      )
      t = apply(
        t,
        {
          kind: 'message',
          text: i
            ? 'Putem include un clip vertical pentru social media?'
            : 'Da, ne interesează. Ne poți trimite propunerea cu drepturile de utilizare?',
        },
        false,
      )
      if (i) t = apply(t, { kind: 'offer', target: 0, text: 'Am inclus clipul în ofertă.' }, false)
      t.log.forEach((e, j) => (e.at -= ((i + 1) * 60 - j * 7) * 60000))
      t.created = t.log[0].at
      return t
    })
}

export function revisedSections(old: Proposal, fresh: Proposal) {
  // Regenerate rule-controlled terms while keeping the edited concept and deliverables.
  return old.sections.map((s) =>
    ['Exclusivitate', 'Drepturi de utilizare', 'Marcare și conformitate'].includes(s.title)
      ? (fresh.sections.find((x) => x.title === s.title) ?? s)
      : s,
  )
}
