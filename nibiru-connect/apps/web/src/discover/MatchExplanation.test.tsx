import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { demoBrief } from '../data/demo/brief'
import { demoDataset } from '../data/demo/dataset'
import { runWindTunnel } from '../engine/windTunnel'
import { MatchExplanation } from './MatchExplanation'
import { catalogDisplay } from './catalogDisplay'
import { explainMoment, explainPartner } from './explainMatch'
import { asDiscovery } from './matchData'

const filters = { category: 'Muzică și festivaluri', goal: 'Expunere' }
const first = {
  id: 'artist-delia', name: 'Delia', category: 'Artist · pop și spectacol',
  rationale: 'Electric Castle a inclus-o pe Delia în programul public al ediției a opta.',
  activation: 'Propune un format scenic clar. Confirmă separat condițiile tehnice, audiența și promovarea.',
  evidence: [{
    title: 'Electric Castle — ediția a opta', url: 'https://electriccastle.ro/',
    detail: 'Electric Castle a inclus-o pe Delia în programul public al ediției a opta.',
  }],
  fit: 60, risk: 40,
  pros: ['Electric Castle — ediția a opta', 'Gen sau format comun: Pop.',
    'Merită explorat pentru expunere. Condițiile se confirmă direct.'],
}
const second = {
  id: 'brand-visa', name: 'Visa', category: 'Plăți', rationale: 'Visa × UNTOLD',
  activation: 'Propune o activare de plăți fără numerar. Verifică mai întâi dacă locația are exclusivitate în categoria plăților.',
  evidence: [{ title: 'Visa × UNTOLD', url: 'https://www.visa.ro/',
    detail: 'Visa își prezintă rolul de partener de plăți al UNTOLD și descrie un punct de hidratare la festival.' }],
  pros: ['Visa × UNTOLD'], cons: ['Canalul de colaborare trebuie confirmat.'],
}
const [artist, brand] = asDiscovery({ mode: 'catalog', partners: [first, second] }).partners

describe('brief match reasoning', () => {
  it('shows distinct compact facts and activation ideas without changing catalog data or scoring', () => {
    const snapshot = structuredClone(artist)
    const a = explainPartner(artist, filters, 'ro')
    const b = explainPartner(brand, filters, 'ro')
    expect(a.summary).toContain('Electric Castle')
    expect(b.summary).toContain('UNTOLD')
    expect(a.reasons).toHaveLength(3)
    expect(b.reasons).toHaveLength(2)
    expect(a.reasons.at(-1)?.detail).toEqual(first.activation)
    expect(b.reasons.at(-1)?.detail).toEqual(second.activation)
    expect(JSON.stringify(b)).not.toMatch(/Expunere|Pop|confirmat|€/)
    expect(artist).toEqual(snapshot)
  })

  it('keeps facts visible and puts the extra reasons inside native disclosure only on compact cards', () => {
    const explanation = explainPartner(catalogDisplay(artist, 'en'), filters, 'en')
    const card = renderToStaticMarkup(<MatchExplanation lang="en" name="Delia" mode="result" explanation={explanation} />)
    const report = renderToStaticMarkup(<MatchExplanation lang="en" name="Delia" mode="report" explanation={explanation} />)
    expect(card).toMatch(/Electric Castle listed Delia.*<details><summary>.*Show more.*Matching genre or format: Pop.*Propose a specific stage format/)
    expect(card).not.toContain('Gen sau format comun')
    expect(report).toContain('Why does this match your brief?')
    expect(report).not.toContain('<details>')
  })

  it('uses the live origin basis without implying location or confirmed attendance', () => {
    const data = { ...artist, live: true as const, pros: ['Gen relevant: Pop', 'Piața aleasă: România (cetățenie).'] }
    const result = explainPartner(data, filters, 'ro')
    expect(result.summary).toContain(data.activation)
    expect(result.reasons[0].detail).toContain('Pop')
    expect(result.reasons[1].detail).toContain('cetățenie')
    expect(JSON.stringify(result)).not.toMatch(/Expunere|disponibil|prezență/)
  })

  it('explains each eligible moment using the current quote, date and age, not an inferred profile', () => {
    const eligible = runWindTunnel(demoBrief, demoDataset).evaluations.filter(row => row.status === 'ELIGIBLE')
    const descriptions = eligible.map(row => {
      const moment = demoDataset.moments.find(m => m.id === row.momentId)!
      return explainMoment(moment, row, demoBrief, 'ro')
    })
    expect(descriptions.map(d => d.summary)).toEqual([
      'Zonă de sampling · public 18+ · cu 500 € sub buget.',
      'TikTok cu creator · public general · cu 785 € sub buget.',
    ])
    expect(descriptions[1].reasons[0].detail).toContain('21 martie 2027')
    expect(descriptions[1].reasons[1].detail).toContain('90 de zile')
    expect(descriptions[1].reasons[2].detail).toBe('4.215 € din 5.000 €')
    const exact = { ...demoBrief, budgetEur: eligible[0].price.totalEur }
    const changed = explainMoment(demoDataset.moments[0], eligible[0], exact, 'en')
    expect(changed.summary).toContain('exactly on budget')
    expect(changed.reasons[0].detail).toContain('20 March 2027')
    expect(changed.reasons[2].detail).toBe('€4,500 of €4,500')
  })
})
