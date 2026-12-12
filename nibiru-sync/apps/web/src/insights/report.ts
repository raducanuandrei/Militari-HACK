import { documented, validDay, type Campaign, type FinanceEntry, type Obligation, type Sources } from './sources'

export type Metric = 'deliveries' | 'orders'
export type Filter = { metric: Metric; definition: string; from: string; to: string }

export function definitions(data: Sources, id: string, metric: Metric) {
  const values = metric === 'deliveries'
    ? data.obligations.filter(r => r.campaignId === id).map(r => r.format)
    : data.finance.flatMap(r => r.campaignId === id && r.kind === 'order' ? [r.method] : [])
  return [...new Set(values)].sort()
}

type Expense = Extract<FinanceEntry, {kind: 'expense'}>
type Item = Obligation | Extract<FinanceEntry, {kind: 'order'}>

function sumPaid(entries: Expense[]) {
  if (!entries.length) return null
  const cents = entries.reduce((sum, r) => sum + r.centsEUR, 0)
  return Number.isSafeInteger(cents) ? cents : null
}

// Same projection for the dashboard, drill-down, ranking and CSV. Dates are
// inclusive UTC event days. updatedAt is freshness, never the event date.
export function report(data: Sources, campaign: Campaign, filter: Filter) {
  const { from, to, metric, definition } = filter
  if (!validDay(from) || !validDay(to) || from > to) return null
  const groups = new Map(campaign.partners.map(p => [p.id, {
    ...p, items: [] as Item[], expenses: [] as Expense[],
  }]))
  const inPeriod = (r: FinanceEntry | Obligation) =>
    r.campaignId === campaign.id && r.day >= from && r.day <= to && documented(r)
  for (const entry of data.finance) {
    if (!inPeriod(entry)) continue
    const group = groups.get(entry.partnerId)!
    if (entry.kind === 'expense' && entry.status === (data.mode === 'owner' ? 'recorded' : 'paid')) group.expenses.push(entry)
    if (metric === 'orders' && entry.kind === 'order' && entry.method === definition
      && entry.status === 'attributed') group.items.push(entry)
  }
  if (metric === 'deliveries') {
    for (const entry of data.obligations) {
      if (inPeriod(entry) && entry.status === (data.mode === 'owner' ? 'reviewed' : 'verified') && entry.format === definition)
        groups.get(entry.partnerId)!.items.push(entry)
    }
  }
  const rows = [...groups.values()].map(group => {
    const { items, expenses } = group
    return {
      ...group,
      value: items.length || null,
      place: null as number | null,
      paid: sumPaid(expenses),
      sources: [...new Set(items.map(item => item.source!))].sort(),
      updated: items.length ? new Date(Math.max(...items.map(i => Date.parse(i.updatedAt!)))).toISOString() : null,
    }
  }).sort((a, b) => b.items.length - a.items.length || a.id.localeCompare(b.id))
  let rank = 0
  rows.forEach((row, i) => {
    if (row.value === null) return
    if (row.value !== rows[i - 1]?.value) rank = i + 1
    row.place = rank
  })
  return {
    organizationId: data.organizationId, mode: data.mode, campaign, filter, rows,
    paid: sumPaid(rows.flatMap(r => r.expenses)),
    total: rows.reduce((count, row) => count + row.items.length, 0) || null,
  }
}
export type Report = NonNullable<ReturnType<typeof report>>
