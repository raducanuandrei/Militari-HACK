import type { Target } from '../personalization/model'
import type { Partner } from './matchData'
import { practicePartner, type PracticeIdentity } from './practicePartners'
import { memberDirectory, testOrigin } from './memberListings'
import { pick, type Member, type Language, type Pair } from './model'

export type DemoIdentity = PracticeIdentity | { local?: false; viewer: string; member: Member; target: Target }

const sampleCopy: Record<Target, { image: string; category: Pair; pro: Pair; con: Pair }> = {
  artist: {
    image: 'synq-editorial-stage.webp',
    category: ['Artist · set live', 'Artist · live set'],
    pro: ['Un set de 45 de minute, cu probă de sunet inclusă.', 'A 45-minute set with soundcheck included.'],
    con: ['Transportul și cazarea se negociază separat.', 'Travel and accommodation are negotiated separately.'],
  },
  brand: {
    image: 'synq-editorial-console.webp',
    category: ['Brand · campanie comună', 'Brand · joint campaign'],
    pro: ['Pachetul include promovare pe canalele ambelor branduri timp de 30 de zile.', 'Includes a 30-day campaign across both brands’ channels.'],
    con: ['Bugetul pentru reclame nu este inclus.', 'Paid media is not included.'],
  },
  creator: {
    image: 'synq-editorial-console.webp',
    category: ['Creator · video', 'Creator · video'],
    pro: ['Două Reels și trei Stories, cu o rundă de modificări.', 'Two Reels and three Stories, including one revision.'],
    con: ['Reutilizarea în reclame cere un acord separat.', 'Reuse in ads requires a separate agreement.'],
  },
  festival: {
    image: 'festival.png',
    category: ['Organizator · festival', 'Festival organiser'],
    pro: ['Stand de 4 m² pentru două zile, cu acces la electricitate.', 'A 4 m² booth for two days, including power.'],
    con: ['Amenajarea și personalul sunt în sarcina brandului.', 'The brand supplies its own setup and staff.'],
  },
}

export function demoPartner(demo: DemoIdentity, lang: Language): Partner {
  if (demo.local) return practicePartner(demo.profile, lang, demo.requester)
  const { member, target } = demo
  const copy = sampleCopy[target]
  const pro = pick(lang, copy.pro)
  const con = pick(lang, copy.con)
  return {
    id: member.partnerId, demo, name: member.name, category: pick(lang, copy.category),
    costEur: member.feeCents == null ? null : member.feeCents / 100, fit: null, risk: null,
    portrait: { url: import.meta.env.BASE_URL + copy.image, creditUrl: '', credit: '' },
    pros: [pro], cons: [con], rationale: pick(lang, ['Oferta de test include: ', 'Sample package: ']) + member.service, activation: member.service ?? '', concern: con,
    evidence: [], contactUrl: '', website: '',
  }
}

// Only the disposable loopback fixture emits this header. A catalog, Gemini
// response or a real member who happens to be named "Demo" cannot opt in.
export async function withDemo(rows: Partner[], target: Target, lang: Language, signal: AbortSignal): Promise<Partner[]> {
  if (!testOrigin()) return rows
  try {
    const directory = await memberDirectory(signal)
    const id = directory.issued.get(target)
    if (!id || rows.some(row => row.id === id)) return rows
    const role = target === 'festival' ? 'brand' : target
    const matches = await directory.search('Demo', role)
    const match = matches.find(entry => entry.partnerId === id && entry.sandbox)
    if (!match || signal.aborted) return rows
    const { partnerId, name, revision, feeCents, service } = match
    const member: Member = { partnerId, name, revision, role, feeCents, service }
    return [demoPartner({ viewer: directory.viewer, member, target }, lang), ...rows]
  } catch {
    // A missing or expired sandbox session must not suppress ordinary results.
    return rows
  }
}
