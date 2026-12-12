import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { CampaignDashboard, Campaigns } from './CampaignDashboard'
import { example } from './fixtures/preview'
import { csv } from './csv'
import { report, type Filter } from './report'
import { readModules, readSources, type ModuleReaders, type Sources } from './sources'

function run(raw: Sources = example, filters: Partial<Filter> = {}) {
  const data = readSources(raw, 'preview')
  return report(data, data.campaigns[0], {
    metric: 'deliveries', definition: 'Video', from: '2026-06-01', to: '2026-06-30', ...filters,
  })!
}

describe('Campaign insights', () => {
  it('defaults to Romanian and accepts the application language without a local switch', () => {
    const ro = renderToStaticMarkup(<CampaignDashboard preview />)
    const en = renderToStaticMarkup(<CampaignDashboard preview lang="en" />)
    expect(ro).toContain('Campanii și clasamente')
    expect(en).toContain('Campaigns and rankings')
    expect(ro + en).not.toMatch(/<select|Limba raportului|Report language/)
  })
  it('joins complete sources from one organization and fails closed on mixed modules', async () => {
    const scope = {mode: 'live' as const, organizationId: 'org'}
    const readers: ModuleReaders = {
      organizationId: scope.organizationId,
      campaigns: async () => ({...scope, campaigns:example.campaigns}),
      obligations: async () => ({...scope, obligations:example.obligations}),
      finance: async () => ({...scope, finance:example.finance}),
    }
    const snapshot = await readModules(readers)
    expect(snapshot.obligations).toHaveLength(4)
    expect(snapshot.finance).toHaveLength(4)
    await expect(readModules({...readers, finance: async () => ({...scope, organizationId:'other',finance:[]})})).rejects.toThrow()
    await expect(readModules({...readers, obligations:async () => example})).rejects.toThrow()
    const invalid = {...example,finance:example.finance.map(entry => ({...entry, organizationId:'other'}))}
    expect(() => run(invalid)).toThrow()
  })
  it('counts unique proven obligations, not revisions, estimates or undated assumptions', () => {
    const { rows, total, paid } = run()
    expect(rows.map(r => [r.id, r.place, r.value])).toEqual([['a',1,2],['b',2,1],['c',null,null]])
    expect(total).toBe(3)
    expect(paid).toBe(45000)
    expect(rows[0].updated).toBe('2026-06-23T12:15:00.000Z')
    expect(rows[0].items.map(i => i.reference)).toEqual(['V1 @ 00:19', 'V2 @ 01:32'])
    expect(rows[1].paid).toBeNull()
  })
  it('uses the entire ledger and excludes other campaigns', () => {
    const many = Array.from({length: 37}, (_, i) => ({...example.obligations[0], id: String(i)}))
    const result = run({...example, obligations: [...many, {...many[0], id:'other',campaignId:'tour'}]})
    expect(result.total).toBe(37)
  })
  it('resolves cancellations and movements before filtering, including out-of-order data', () => {
    const d = example.obligations[0]
    for (const change of [{day:'2026-07-01'}, {status:'revoked' as const}, {format:'Story'},
      {reference:null}, {source:' '}, {updatedAt:'2026-02-31T12:00:00Z'}]) {
      const result = run({...example, obligations:[{...d, ...change, version:3}, d, d]})
      expect(result.total).toBeNull()
      expect(result.rows.every(r => r.place === null)).toBe(true)
    }
  })
  it('treats both endpoints as inclusive and ties deterministically', () => {
    const result = run(example, {from:'2026-06-08', to:'2026-06-08'})
    expect(result.rows.map(r => r.place)).toEqual([1,1,null])
    expect(run(example, {from:'2026-06-09'}).paid).toBeNull()
    expect(run(example, {from:'2026-07-01'})).toBeNull()
    expect(run(example, {from:'2026-02-29'})).toBeNull()
  })
  it('keeps code and UTM attribution separate and drops voided orders and expenses', () => {
    const result = run(example, {metric:'orders',definition:'utm'})
    expect(result.rows.map(r => [r.id,r.value])).toEqual([['b',1],['a',null],['c',null]])
    const finance = example.finance.flatMap(r => [r, {...r, status:'void' as const,version:2}])
    const voided = run({...example,finance}, {metric:'orders',definition:'code'})
    expect(voided.total).toBeNull()
    expect(voided.paid).toBeNull()
  })
  it('rejects preview in live mode, invalid joins and contradictory revisions', () => {
    expect(() => readSources(example, 'live')).toThrow()
    const d = example.obligations[0]
    expect(() => run({...example,obligations:[{...d,partnerId:'other'}]})).toThrow()
    expect(() => run({...example,obligations:[d,{...d,reference:'other'}]})).toThrow()
    expect(() => run({...example,organizationId:''})).toThrow()
  })
  it('exports exactly the selected rows, evidence and period, including unranked entries', () => {
    const result = run(example,{from:'2026-06-22'})
    const file = csv(result,'ro')
    expect(file.trim().split('\r\n')).toHaveLength(result.rows.length+1)
    expect(file).toContain('"2026-06-22","2026-06-30","Livrabile dovedite","Video","livrabile","1","a","Studio A","1"')
    expect(file).toContain('D2 · v1')
    expect(file).not.toContain('D1 ·')
    expect(file).toContain('"","c","Studio C","Date insuficiente"')
    expect(file).toContain('Preview · Date fictive')
    result.rows[0].name=' =X,"ok"'
    expect(csv(result,'en')).toContain('"\' =X,""ok"""')
    expect(csv(result,'en')).toContain('"Insufficient data"')
  })
  it('starts empty with no sample in live sessions and localizes the whole report', () => {
    const blank = renderToStaticMarkup(<CampaignDashboard preview={false}/>)
    expect(blank).toContain('Date insuficiente')
    expect(blank).not.toMatch(/Studio A|Live Sessions|Încarcă exemplul|EMV|ROI/)
    const data = readSources(example, 'preview')
    const en = renderToStaticMarkup(<Campaigns data={data} lang="en"/>)
    expect(en).toContain('Proven deliverables')
    expect(en).toContain('Outside the ranking')
    expect(en).toContain('Insufficient data')
    expect(en).not.toMatch(/Plăți|Livrabile|Dovezi|Locul|Date insuficiente/)
    expect(en.match(/<li>/g)).toHaveLength(2)
    expect(en).not.toContain('V1 @ 00:17')
    expect(renderToStaticMarkup(<Campaigns data={{...data,campaigns:[]}} lang="ro"/>)).toContain('Date insuficiente')
  })
})
