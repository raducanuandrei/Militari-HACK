import type { OfferSummary } from './connectTools'

// The inbox endpoint returns only the latest version per negotiation, newest first.
// Keep distinct IDs even if a brand negotiates several offers under the same title.
export function latestNegotiations(rows: OfferSummary[]) {
  const byId = new Map<string, OfferSummary>()
  for (const row of rows) {
    const current = byId.get(row.id)
    if (!current || Date.parse(row.createdAt) > Date.parse(current.createdAt)) byId.set(row.id, row)
  }
  return [...byId.values()]
}

// We know when the current offer was created, not when (or if) it was sent.
// A cue is advisory only, based on the last successful refresh, never a timer.
export function reviewFollowUp(item: OfferSummary, asOf: number) {
  return item.status === 'pending' && !item.repliedAt
    && Date.parse(item.expiresAt ?? '') > asOf
    && asOf - Date.parse(item.createdAt) >= 48 * 60 * 60 * 1000
}
