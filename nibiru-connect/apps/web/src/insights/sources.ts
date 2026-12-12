/** A single organisation's complete module exports, never an inbox page.
 * IDs stay stable across contract revisions. Each obligation represents one
 * deliverable and each sale one attributed order, not a click or an estimate.
 */
type Named = { id: string; name: string }
export type Campaign = Named & { partners: Named[]; from: string; to: string }
type RecordBase = {
  id: string
  version: number
  campaignId: string
  partnerId: string
  day: string
  source: string | null
  reference: string | null
  updatedAt: string | null
}
export type Obligation = RecordBase & {
  format: string
  status: 'verified' | 'reviewed' | 'pending' | 'revoked'
}
export type FinanceEntry = RecordBase & (
  | { kind: 'expense'; centsEUR: number; status: 'paid' | 'recorded' | 'estimated' | 'void' }
  | { kind: 'order'; method: 'utm' | 'code'; status: 'attributed' | 'pending' | 'void' }
)
export type Sources = {
  mode: 'live' | 'preview' | 'owner'
  organizationId: string
  campaigns: Campaign[]
  obligations: Obligation[]
  finance: FinanceEntry[]
}

// The owners supply complete, access-controlled snapshots. The selected
// period must never be passed upstream before superseded versions are removed.
type Scope = Pick<Sources, 'organizationId' | 'mode'>
export type ModuleReaders = {
  organizationId: string
  campaigns: () => Promise<Scope & Pick<Sources, 'campaigns'>>
  finance: () => Promise<Scope & Pick<Sources, 'finance'>>
  obligations: () => Promise<Scope & Pick<Sources, 'obligations'>>
}

export async function readModules(modules: ModuleReaders) {
  const [catalog, ledger, fulfillment] = await Promise.all([
    modules.campaigns(), modules.finance(), modules.obligations(),
  ])
  for (const snapshot of [catalog, ledger, fulfillment]) {
    if (snapshot.mode !== 'live' || snapshot.organizationId !== modules.organizationId) throw Error('scope')
  }
  return readSources({
    mode: 'live', organizationId: modules.organizationId, campaigns: catalog.campaigns,
    finance: ledger.finance, obligations: fulfillment.obligations,
  }, 'live')
}

export function validDay(value: string) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value
}
const text = (value: unknown) => typeof value === 'string' && value.trim() !== ''
function named(items: Named[]) {
  return Array.isArray(items) && items.every(item => text(item.id) && text(item.name))
    && new Set(items.map(item => item.id)).size === items.length
}

// Reject malformed joins instead of silently reporting part of an import.
export function readSources(input: unknown, mode: Sources['mode']): Sources {
  const data = input as Sources
  if (data.mode !== mode || !text(data.organizationId) || !named(data.campaigns)
    || !Array.isArray(data.finance) || !Array.isArray(data.obligations)) throw Error('sources')
  const partners = new Map<string, Set<string>>()
  function sameScope(item: object) {
    return (!('organizationId' in item) || item.organizationId === data.organizationId)
      && (!('mode' in item) || item.mode === mode)
  }
  for (const c of data.campaigns) {
    if (!sameScope(c) || !named(c.partners) || !c.partners.every(sameScope)
      || !validDay(c.from) || !validDay(c.to) || c.from > c.to) throw Error('campaign')
    partners.set(c.id, new Set(c.partners.map(p => p.id)))
  }
  function valid(r: RecordBase) {
    return sameScope(r) && text(r.id) && partners.get(r.campaignId)?.has(r.partnerId)
      && Number.isSafeInteger(r.version) && r.version > 0 && validDay(r.day)
      && [r.source, r.reference, r.updatedAt].every(v => v == null || typeof v === 'string')
  }
  for (const r of data.obligations) {
    if (!valid(r) || !text(r.format) || !(mode === 'owner' ? r.status === 'reviewed' : ['verified', 'pending', 'revoked'].includes(r.status))) throw Error('obligation')
  }
  for (const r of data.finance) {
    if (!valid(r)) throw Error('finance')
    if (r.kind === 'expense' && (mode === 'owner' ? r.status === 'recorded' : ['paid', 'estimated', 'void'].includes(r.status))
      && Number.isSafeInteger(r.centsEUR) && r.centsEUR >= 0) continue
    if (mode !== 'owner' && r.kind === 'order' && ['code', 'utm'].includes(r.method)
      && ['attributed', 'pending', 'void'].includes(r.status)) continue
    throw Error('finance')
  }
  return {
    ...data,
    obligations: current(data.obligations, () => 'obligation'),
    finance: current(data.finance, r => r.kind),
  }
}

// Resolve revisions before filtering by dates, partner, status or definition.
// A late cancellation outside the period must still supersede the old record.
function current<T extends RecordBase>(records: T[], kind: (r: T) => string) {
  const latest = new Map<string, T>()
  for (const r of records) {
    const key = JSON.stringify([r.campaignId, kind(r), r.id])
    const old = latest.get(key)
    if (!old || old.version < r.version) latest.set(key, r)
    else if (old.version === r.version) {
      const keys = [...new Set([...Object.keys(old), ...Object.keys(r)])]
      if (JSON.stringify(old, keys) !== JSON.stringify(r, keys)) throw Error('ambiguous revision')
    }
  }
  return Array.from(latest.values())
}

export function documented(r: RecordBase) {
  return !!(r.reference?.trim() && r.source?.trim() && r.updatedAt
    && validDay(r.updatedAt.slice(0, 10)) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/.test(r.updatedAt)
    && Number.isFinite(Date.parse(r.updatedAt)))
}
