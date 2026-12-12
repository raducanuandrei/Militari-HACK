import { labels, reportLabels, type Language } from './labels'
import type { Report } from './report'

export function describe(r: Report, lang: Language) {
  const l = reportLabels(lang, r.mode)
  const { metric, definition, from, to } = r.filter
  return {
    metric: l[metric], period: from + ' – ' + to,
    definition: metric === 'orders' && (definition === 'utm' || definition === 'code')
      ? l[definition] : definition || l.empty,
    unit: metric === 'orders' ? l.orderUnit : l.deliveryUnit,
  }
}

export function evidence(item: Report['rows'][number]['items'][number] | Report['rows'][number]['expenses'][number]) {
  return [item.id, 'v' + item.version, item.day, item.source, item.reference, item.updatedAt].join(' · ')
}
export function euros(cents: number | null, lang: Language) {
  if (cents === null) return labels[lang].empty
  return new Intl.NumberFormat(lang === 'ro' ? 'ro-RO' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100)
}

function cell(value: string | number) {
  const s = String(value)
  const safe = /^\s*[=+@-]|^[\t\r\n]/.test(s) ? "'" + s : s
  return '"' + safe.replaceAll('"', '""') + '"'
}

export function csv(r: Report, lang: Language) {
  const l = reportLabels(lang, r.mode)
  const d = describe(r, lang)
  const header = [l.mode, l.org, l.campaign + ' ID', l.campaign, l.from, l.to, l.metric, l.definition,
    l.unit, l.rank, l.partner + ' ID', l.partner, l.value, l.source, l.updated, l.details, l.paid + ' (EUR)', l.expenses]
  const rows = r.rows.map(row => [
    r.mode === 'preview' ? l.preview : l.live, r.organizationId, r.campaign.id, r.campaign.name,
    r.filter.from, r.filter.to, d.metric, d.definition, d.unit, row.place ?? '', row.id, row.name,
    row.value ?? l.empty, row.sources.join(' / '), row.updated ?? '', row.items.map(evidence).join(' | '),
    row.paid === null ? l.empty : (row.paid / 100).toFixed(2),
    row.expenses.map(p => evidence(p) + ' · ' + (p.centsEUR / 100).toFixed(2) + ' EUR').join(' | '),
  ])
  return '\uFEFF' + [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n'
}

export function downloadReport(r: Report, lang: Language) {
  const url = URL.createObjectURL(new Blob([csv(r, lang)], { type: 'text/csv;charset=utf-8' }))
  const name = ['synq', r.mode, r.filter.metric, r.filter.from, r.filter.to].join('-')
  Object.assign(document.createElement('a'), { href: url, download: name + '.csv' }).click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
