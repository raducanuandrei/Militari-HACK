import { describe, it, expect } from 'vitest'
import { apply, assess, campaign, create, seed, simulate, latest } from './model'
import { roles } from '../data/demo/profiles'
import { demoBrief } from '../data/demo/brief'
import { ics, template } from './helpers'
const fresh = () => create('Brand', campaign('Brand', demoBrief, 'm-a-opening-sampling', 'sample', 'demo'), 'test')
describe('Connect', () => {
  it('starts on an eligible campaign only', () => {
    expect(fresh().phase).toBe('Discovered')
    expect(() => campaign('Brand', { ...demoBrief, budgetEur: 1 }, 'm-a-opening-sampling', 'test', '')).toThrow()
  })
  it('keeps messages and stages on serialization', () => {
    const t = simulate(fresh(), { kind: 'message', text: 'Hi' })
    expect(JSON.parse(JSON.stringify(t)).log[0].text).toBe('Hi')
    expect(simulate(t, { kind: 'message', text: 'Next' }).phase).toBe('Awaiting Response')
  })
  it('simulates a revision and acceptance without overwriting v1', () => {
    const t = simulate(fresh(), { kind: 'offer', target: 0 })
    expect(t.phase).toBe('In Negotiation')
    const r = simulate(t, { kind: 'offer', target: 1, rights: 'paid30' })
    expect(r.phase).toBe('Accepted')
    expect(latest(r)?.version).toBe(2)
    expect(r.log[0].offer?.price.totalEur).toBe(4500)
    expect(r.c.proposal.price.totalEur).toBe(4050)
    expect(() => simulate(r, { kind: 'offer', target: 2 })).toThrow()
  })
  it('restricts counteroffers and rejects unconfirmed rights', () => {
    const t = apply(fresh(), { kind: 'offer', target: 0 }, true)
    expect(() => apply(t, { kind: 'counter', target: 1 }, true)).toThrow()
    expect(() => apply(t, { kind: 'counter', target: 1, rights: 'perpetual' }, false)).toThrow()
    expect(apply(t, { kind: 'counter', target: 1, exclusive: false }, false).phase).toBe('Counteroffer Received')
  })
  it.each(roles)('seeds eligible %s threads with editable templates', (role) => {
    const t = seed(role)[0]
    expect(assess(role, t.c.brief, t.c.momentId).status).toBe('ELIGIBLE')
    expect(template(t, 2, 0)).toContain(t.c.proposal.moment.title)
  })
  it('escapes calendar fields and computes UTC end times', () => {
    const s = ics({ start: '2027-01-01T10:00:00Z', minutes: 30, url: '', notes: '', title: 'A\nB' }, 'id')
    expect(s).toContain('DTEND:20270101T103000Z')
    expect(s).toContain('SUMMARY:A\\nB')
  })
})
