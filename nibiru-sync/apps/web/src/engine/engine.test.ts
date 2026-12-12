import { describe, expect, it } from 'vitest'
import { demoBrief } from '../data/demo/brief'
import { demoDataset } from '../data/demo/dataset'
import { quote } from './pricing'
import { evaluate } from './rules'
import type { Brief, Status } from './types'
import { runWindTunnel } from './windTunnel'

const statusOf = (brief: Brief) =>
  Object.fromEntries(runWindTunnel(brief, demoDataset).evaluations.map((e) => [e.momentId, e.status]))

describe('pricing', () => {
  const a = demoDataset.moments.find((m) => m.id === 'm-a-opening-sampling')!

  it('aplică multiplicatorul de drepturi și prima de exclusivitate', () => {
    expect(quote(a, 'paid90', true)).toMatchObject({ baseEur: 3000, rightsEur: 1050, exclusivityEur: 450, totalEur: 4500 })
    expect(quote(a, 'organic', false).totalEur).toBe(3000)
    expect(quote(a, 'perpetual', false).totalEur).toBe(5250)
  })

  it('crește exact cu multiplicatorul la trecerea pe paid 90 de zile', () => {
    const organic = quote(a, 'organic', false).totalEur
    expect(quote(a, 'paid90', false).totalEur).toBe(Math.round(organic * 1.35))
  })
})

describe('reguli pe brief-ul demo (5.000 €)', () => {
  const expected: Record<string, Status> = {
    'm-a-opening-sampling': 'ELIGIBLE',
    'm-e-creator-tiktok': 'ELIGIBLE',
    'm-b-main-room-visual': 'REJECTED_EXCLUSIVITY',
    'm-c-backstage-reel': 'UNCONFIRMED_RIGHTS',
    'm-d-headliner-moment': 'OVER_BUDGET',
    'm-f-dj-drop': 'UNAVAILABLE',
    'm-g-sunset-reel': 'OUT_OF_RANGE',
  }

  it('dă starea așteptată pentru fiecare moment', () => {
    expect(statusOf(demoBrief)).toEqual(expected)
  })

  it('motivează respingerea pe exclusivitate cu numele deținătorului', () => {
    const b = demoDataset.moments.find((m) => m.id === 'm-b-main-room-visual')!
    const ev = evaluate(demoBrief, b, demoDataset.locks, demoDataset.talents)
    expect(ev.checks.find((c) => c.rule === 'exclusivity')?.message).toContain('Aqua Volta')
  })

  it('ignoră exclusivitățile din alte categorii', () => {
    const telecom = { ...demoBrief, category: 'telecom' as const, brandName: 'Alt brand' }
    expect(statusOf(telecom)['m-a-opening-sampling']).toBe('REJECTED_EXCLUSIVITY')
    expect(statusOf(demoBrief)['m-a-opening-sampling']).toBe('ELIGIBLE')
  })

  it('semnalează CNA pentru creatorul peste prag, nenotificat', () => {
    const e = runWindTunnel(demoBrief, demoDataset).evaluations.find((x) => x.momentId === 'm-e-creator-tiktok')!
    expect(e.cna).toMatchObject({ inScope: true, notified: false })
  })
})

describe('Wind Tunnel', () => {
  it('la 5.000 € confirmă pachete', () => {
    const r = runWindTunnel(demoBrief, demoDataset)
    expect(r.globalStatus).toBe('CONFIRMED')
    expect(r.eligibleCount).toBe(2)
  })

  it('la 3.500 € afișează „Niciun pachet confirmat” cu sugestii', () => {
    const r = runWindTunnel({ ...demoBrief, budgetEur: 3500 }, demoDataset)
    expect(r.globalStatus).toBe('NONE_CONFIRMED')
    expect(r.eligibleCount).toBe(0)
    const a = r.suggestions.filter((s) => s.momentId === 'm-a-opening-sampling')
    expect(a.find((s) => s.kind === 'raise_budget')?.deltaEur).toBe(1000)
    expect(r.suggestions.some((s) => s.kind === 'confirm_rights' && s.momentId === 'm-c-backstage-reel')).toBe(true)
  })

  it('la produs 18+ blochează creatorul cu public general, păstrează seara de club', () => {
    const s = statusOf({ ...demoBrief, adultOnlyProduct: true })
    expect(s['m-e-creator-tiktok']).toBe('BLOCKED_AGE')
    expect(s['m-a-opening-sampling']).toBe('ELIGIBLE')
  })

  it('cu drepturi paid 30 de zile, momentul C devine eligibil', () => {
    expect(statusOf({ ...demoBrief, rights: 'paid30' })['m-c-backstage-reel']).toBe('ELIGIBLE')
  })

  it('e determinist', () => {
    expect(runWindTunnel(demoBrief, demoDataset)).toEqual(runWindTunnel(demoBrief, demoDataset))
  })
})

it('blochează alcoolul pentru public general chiar fără bifa 18+', () => {
  for (const category of ['beer','spirits'] as const) {
    const m = demoDataset.moments.find(m => m.audienceMinAge === 0 && m.city === demoBrief.city)!
    const ev = evaluate({...demoBrief, category, adultOnlyProduct:false},m,[],demoDataset.talents)
    expect(ev.checks.find(c=>c.rule==='age')?.pass).toBe(false)
  }
})
