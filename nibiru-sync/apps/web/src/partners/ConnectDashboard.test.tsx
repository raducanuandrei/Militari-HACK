import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConnectDashboard } from './ConnectDashboard'
import { latestNegotiations, reviewFollowUp } from './connectSummary'
import { summaries, type OfferSummary } from './connectTools'

const row: OfferSummary = {
  id: 'key', title: 'Private campaign', partnerName: 'Private owner', status: 'pending',
  createdAt: '2026-03-28T15:00:00Z', expiresAt: '2026-04-04T15:00:00Z',
}

describe('Private Connect dashboard', () => {
  it('counts unique negotiations, not versions, participants or titles', () => {
    const rows = latestNegotiations(summaries({ offers: [
      row, { ...row, id: 'pending' },
      { ...row, status: 'interested', createdAt: '2026-03-29T15:00:00Z' },
      { ...row, id: 'counter', status: 'counter', note: 'Private reply', cashAmount: 1900 },
      { ...row, id: 'expired', status: 'expired' }, { ...row, id: 'declined', status: 'declined' },
      { ...row, status: 'counter', createdAt: '2026-03-27T15:00:00Z' },
    ] }))
    expect(rows).toHaveLength(5)
    expect(rows.find(item => item.id === row.id)?.status).toBe('interested')
    const html = renderToStaticMarkup(<ConnectDashboard items={rows} selected="counter" onFilter={() => {}} />)
    expect([...html.matchAll(/<strong>(\d+)<\/strong>/g)].map(match => match[1])).toEqual(['5', '1', '1', '1'])
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html).not.toMatch(/Private|1900|€|ROI|contract|<form|<input|mailto:/)
  })

  it('flags only still-open unanswered offers after 48 elapsed hours, never a presumed send', () => {
    const cutoff = Date.parse('2026-03-30T15:00:00Z')
    expect(reviewFollowUp(row, cutoff - 1)).toBe(false)
    expect(reviewFollowUp(row, cutoff)).toBe(true)
    expect(reviewFollowUp(row, Date.parse(row.expiresAt!))).toBe(false)
    expect(reviewFollowUp({ ...row, expiresAt: undefined }, cutoff)).toBe(false)
    expect(reviewFollowUp({ ...row, repliedAt: row.createdAt }, cutoff)).toBe(false)
    for (const status of ['counter', 'declined', 'expired', 'interested'] as const) {
      expect(reviewFollowUp({ ...row, status }, cutoff)).toBe(false)
    }
  })
})
