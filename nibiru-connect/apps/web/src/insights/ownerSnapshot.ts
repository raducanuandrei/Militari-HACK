import { readSources, validDay, type FinanceEntry, type Obligation } from './sources'

type Line = {
  id: string; description: string; quantity: string; unit: string; reference: string | null; eligible: boolean
}
type Selection = {
  opportunityId: string; offerVersion: number; title: string; partner: string
  contractId: string; contractVersion: number; updatedAt: string; items: Line[]
  expenses: { id: string; centsEUR: number; day: string; updatedAt: string }[]
}
export type Snapshot = { organizationId: string; asOf: string; rows: Selection[] }

export async function snapshot(tokens: string[]): Promise<Snapshot> {
  const result = await fetch('/api/v1/contracts/insights/snapshot', {
    method: 'POST', credentials: 'same-origin', mode: 'same-origin', redirect: 'error',
    headers: { 'Content-Type': 'application/json' }, cache: 'no-store', referrerPolicy: 'no-referrer',
    body: JSON.stringify({ offers: tokens.map(ownerToken => ({ ownerToken })) }),
  })
  if (!result.ok) throw Error('unavailable')
  const data = await result.json() as Snapshot
  if (!data.organizationId || !data.rows || data.rows.length !== tokens.length) throw Error('scope')
  return data
}

// Approval applies only to this snapshot, not to the underlying contract. Re-read
// all links as the same owner before allowing the private, in-memory report.
export function ownerReport(original: Snapshot, fresh: Snapshot, fields: FormData) {
  if (original.organizationId !== fresh.organizationId || !fresh.rows.length
    || JSON.stringify(original.rows) !== JSON.stringify(fresh.rows)) throw Error('stale')
  const code = (key: string) => {
    const id = String(fields.get(key) ?? '').trim()
    if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,47}$/.test(id)) throw Error('invalid id')
    return id
  }
  if (!fields.has('approved')) throw Error('approval')
  const campaignId = code('campaign')
  const partners = fresh.rows.map(row => ({ id: code(row.opportunityId), name: row.partner }))
  if (new Set(partners.map(p => p.id.toLowerCase())).size !== partners.length) throw Error('duplicate partner')
  const obligations: Obligation[] = []
  const finance: FinanceEntry[] = []
  fresh.rows.forEach((row, i) => {
    const partnerId = partners[i].id
    const source = row.opportunityId + ' v' + row.offerVersion
    for (const item of row.items) {
      if (!item.eligible || !item.reference || !fields.has('checked:' + item.id)) continue
      const day = String(fields.get('day:' + item.id) ?? '')
      if (code('format') === 'none' || !validDay(day) || day > fresh.asOf.slice(0, 10)) throw Error('date')
      obligations.push({
        campaignId, partnerId, id: item.id, version: row.contractVersion, status: 'reviewed',
        source: source + ' · ' + row.contractId, reference: item.reference, updatedAt: row.updatedAt,
        format: code('format'), day,
      })
    }
    for (const entry of row.expenses) finance.push({
      ...entry, campaignId, partnerId, version: row.offerVersion, kind: 'expense',
      status: 'recorded', source, reference: 'Finance/' + entry.id,
    })
  })
  const days = [...finance, ...obligations].map(x => x.day).sort()
  const from = days[0] ?? fresh.asOf.slice(0, 10)
  return readSources({
    mode: 'owner', organizationId: fresh.organizationId, obligations, finance,
    campaigns: [{id: campaignId, name: campaignId, partners, from, to: days.at(-1) ?? from}],
  }, 'owner')
}
