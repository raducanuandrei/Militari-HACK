import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { blankBrief, categories, goals } from './discoveryModel'
import { breakEven, catalogCriteria, compareStrategies, initialPlan } from './strategy'
import { StrategyPlanner } from './StrategyPlanner'

const draft = { ...blankBrief, city: 'Cluj-Napoca', audience: 'Grup privat', title: 'Confidențial', contribution: 'Negociere internă',
  category: 'Food & lifestyle', goal: 'Clienți noi', budgetEur: '1997.40', genre: 'Trap', artistType: 'solo' }
const plan = initialPlan(draft, 'RO')

describe('Strategies are hypotheses, never paid searches, forecasts or offers', () => {
  it('keeps the existing event, hidden filters and private notes out of the public catalog request', () => {
    const { routes, sales } = compareStrategies(plan)
    expect(sales).toBe(true)
    expect(routes.map(r => r.id)).toEqual(['distribution','event','creator'])
    const body = catalogCriteria(plan, routes[0], 'Retail alimentar')
    expect(body).toMatchObject({ title: 'Eveniment fără nume', targetKind: 'brand', category: plan.category, goal: plan.goal,
      webResearch: false, audience: '', city: '', budgetEur: null, contribution: '', eventDate: null, artistType: '', genres: ['Retail alimentar'] })
    expect(JSON.stringify(body)).not.toMatch(/Cluj|Grup|Confiden|Negociere|Trap|1997|solo/)
    expect(catalogCriteria(plan, routes[0], 'private')).toBeNull()
    expect(catalogCriteria(plan, routes[1], '')).toBeNull()
    expect(catalogCriteria(plan, routes[2], 'Gastronomie')?.targetKind).toBe('creator')
  })
  it('never remaps venues, unsupported markets or physical-only activations to different partners', () => {
    for (const goal of goals) for (const category of categories) {
      const current = { ...plan, goal, category }
      const { routes } = compareStrategies(current)
      expect(routes.length).toBeGreaterThanOrEqual(2)
      expect(routes.length).toBeLessThanOrEqual(3)
      expect(new Set(routes.map(route => route.id)).size).toBe(routes.length)
      for (const r of routes) {
        expect([r.action,r.give,r.get,r.why,r.risk,r.proof].every(Boolean)).toBe(true)
        expect(Boolean(catalogCriteria(current, r, r.interest ?? ''))).toBe(r.catalogue)
        expect(catalogCriteria({ ...current, market:'GB' }, r, '')).toBeNull()
        expect(r.target).not.toBe('artist')
      }
      const abroad = compareStrategies({ ...current, market:'GB' })
      expect(abroad.routes.some(route => route.catalogue)).toBe(false)
      const online = compareStrategies({ ...current, onlineOnly:true })
      expect(online.routes.filter(route => route.physical).every(route => !route.catalogue && route.constraint)).toBe(true)
    }
  })
  it('compares by one measurable outcome per goal and abstains when a cash-only brief has no cash', () => {
    const b2b = compareStrategies({ ...plan, category:'Business și tehnologie' })
    expect(b2b.sales).toBe(false)
    expect(b2b.kpi).toContain('decidenți')
    expect(b2b.routes[0].title).toContain('firme')
    expect(compareStrategies({ ...plan, goal:'Finanțare' }).kpi).toContain('minus')
    expect(compareStrategies({ ...plan, goal:'Produse și servicii' }).kpi).toContain('evitat')
    expect(compareStrategies({ ...plan, resource:'Buget', budgetEur:'0' }).routes.every(r => !!r.constraint && !r.catalogue)).toBe(true)
  })
  it('never substitutes the budget for a full cost, rounds up, treats unknown and zero differently', () => {
    expect(breakEven('', '10')).toBeNull()
    expect(breakEven('10', '')).toBeNull()
    expect(breakEven('10', '0')).toBeNull()
    expect(breakEven('0', '10')).toBe(0)
    expect(breakEven('1200', '10')).toBe(120)
    expect(breakEven('1200,01', '10')).toBe(121)
    expect(breakEven('3000', '10')).toBe(300)
  })
  it('starts on goals, not partners, without sending or personalizing through a provider', () => {
    const html = renderToStaticMarkup(<StrategyPlanner brief={draft} market="RO" close={() => {}}/>)
    expect(html).toContain('Ce vrei să obții?')
    expect(html).toContain('Compară variantele')
    expect(html).not.toMatch(/href=|LIVE|searchTerms|Confidențial|Trap/)
  })
})
