import { secureUrl, type Evidence, type Partner, type TargetKind } from './matchData'
import type { Language } from './model'
import { optionLabel } from './options'
import { portraits } from './portraits'
import type { ResearchData } from './researchData'

export type GroundedCriterion = {
  key: 'audience' | 'delivery' | 'precedent'
  status: 'supports' | 'partial' | 'concern'
  detail: string
  sourceUrl: string
}

export type GroundedReport = {
  kind: TargetKind
  evidenceCoverage: number
  benefitRequester: string
  benefitPartner: string
  verificationQuestion: string
  criteria: GroundedCriterion[]
  businessSource?: string
}

const obj = (v: unknown): Record<string, unknown> => v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {}
const lines = (v: unknown, n: number): unknown[] => Array.isArray(v) && v.length <= n ? v : []
const plain = (v: unknown, cap = 320): string => typeof v === 'string' && v.length <= cap
  && !/[@<>\p{Cc}]|https?:\/\/|\bwww\./iu.test(v) ? v.trim() : ''
const percent = (v: unknown) => Number.isInteger(v) && typeof v === 'number' && v >= 0 && v <= 100 ? v : null
const canonical = (v: string) => v.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')
const host = (url: string) => new URL(url).hostname.replace(/^www\./, '')

// Match an attributed, shipped image only. Never fetch model-generated image URLs,
// select a stock face, or infer an account or contact from a similar display name.
function knownPortrait(value: unknown, kind: TargetKind, name: string) {
  const picture = obj(value)
  const key = kind + '-' + canonical(name)
  if (!Object.hasOwn(portraits, key)) return
  const portrait = portraits[key]
  if (picture.creditUrl === '/partner-portraits/credits.html#' + key &&
      picture.url === '/partner-portraits/' + portrait.url.split('/').pop()) return portrait
}

// These rows stay ephemeral and cannot be mistaken for members. Only show a
// signal or a score when the report and the provider's source list corroborate it.
export function groundedCards(raw: unknown, sources: ResearchData['sources'], kind: TargetKind, language: Language): Partner[] {
  const approved = new Map(sources.map(item => [secureUrl(item.url), item.title]))
  const ids = new Set<string>()
  const names = new Set<string>()
  const partners: Partner[] = []
  for (const candidate of lines(raw, 5)) {
    const row = obj(candidate)
    const id = plain(row.id, 40)
    const name = plain(row.name, 80)
    const category = optionLabel(language, plain(row.category, 100))
    const key = canonical(name)
    if (!/^grounded-[a-f0-9]{16}$/.test(id) || row.targetKind !== kind || !category || !key || names.has(key) || ids.has(id)) continue
    const rationale = plain(row.rationale)
    const evidence: Evidence[] = []
    for (const value of lines(row.evidence, 8)) {
      const item = obj(value)
      const url = secureUrl(item.url)
      const detail = plain(item.detail)
      const title = url && approved.has(url) ? plain(approved.get(url)) || host(url) : ''
      if (url && title && detail) evidence.push({ title, url, detail })
    }
    if (!rationale || !evidence.some(item => item.detail === rationale)) continue
    const report = obj(row.report)
    const criteria: GroundedCriterion[] = []
    const supplied = lines(report.criteria, 3)
    for (const value of supplied) {
      const item = obj(value)
      const { key, status } = item
      const detail = plain(item.detail)
      const sourceUrl = secureUrl(item.sourceUrl)
      if ((key !== 'audience' && key !== 'delivery' && key !== 'precedent') ||
          (status !== 'supports' && status !== 'partial' && status !== 'concern') ||
          criteria.some(line => line.key === key) ||
          !evidence.some(fact => fact.detail === detail && fact.url === sourceUrl)) continue
      criteria.push({ key, status, detail, sourceUrl })
    }
    const coverage = criteria.length && supplied.length === criteria.length ? percent(row.evidenceCoverage) ?? 0 : 0
    const enough = coverage === 100 && criteria.length === 3 && new Set(criteria.map(line => host(line.sourceUrl))).size >= 2
    const cited = (value: unknown) => evidence.some(item => item.detail === plain(value)) ? plain(value) : ''
    const contact = obj(row.businessContact)
    const businessSource = contact.available === true ? secureUrl(contact.sourceUrl) : ''
    const question = plain(report.verificationQuestion)
    partners.push({
      id, name, category, rationale, activation: question, live: true, risk: null, costEur: null, fit: enough ? percent(row.fit) : null,
      pros: criteria.filter(item => item.status === 'supports').map(item => item.detail),
      cons: criteria.filter(item => item.status !== 'supports').map(item => item.detail),
      contactUrl: '', website: '', portrait: knownPortrait(row.portrait, kind, name), evidence,
      grounded: { kind, evidenceCoverage: coverage, criteria, benefitRequester: cited(report.benefitRequester),
        benefitPartner: cited(report.benefitPartner), verificationQuestion: question, businessSource: businessSource || undefined },
    })
    ids.add(id)
    names.add(key)
  }
  return partners
}
