import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { ConnectView } from '../partners/PartnerTabs'
import { ownerReport, type Snapshot } from './ownerSnapshot'
import { report } from './report'
import { csv } from './csv'

const updatedAt = '2026-06-05T05:10:00Z'
const row = {
  opportunityId: 'offer-1', offerVersion: 2, partner: 'A', title: 'Program',
  contractId: 'contract-a', contractVersion: 3, updatedAt,
  items: [{ id: 'one', description: 'Screen', quantity: '60', unit: 'min', reference:'FILE A', eligible:true }],
  expenses: [{ id: 'payment-a', day: '2026-06-03', centsEUR: 45000, updatedAt }],
}
const sample: Snapshot = { organizationId: 'team', asOf: updatedAt, rows:[row,
  { ...row, partner:'B', opportunityId:'offer-2', contractId:'contract-b', expenses:[],
    items:[{...row.items[0], id:'two', reference:null, eligible:false}] },
] }
function makeForm() {
  const values = new FormData()
  for (const [k,v] of Object.entries({approved:'on',campaign:'campaign-1',format:'Reel',
    'offer-1':'studio-a','offer-2':'studio-b','checked:two':'on','checked:one':'on','day:one':'2026-06-03'}))
    values.set(k,v)
  return values
}

describe('private campaign review', () => {
  it('mounts in Connect with the shared locale; only preview can load sample data', () => {
    for (const auth of [true,false]) {
      const result = renderToStaticMarkup(<LocaleProvider initialLocale="en">
        <ConnectView authenticated={auth} resume="Resume" />
      </LocaleProvider>)
      expect(result).toContain('Campaigns and rankings')
      expect(result.includes('Load example')).toBe(!auth)
      expect(result.includes('Private report')).toBe(auth)
      expect(result).not.toContain('type="file"')
    }
  })
  it('ranks eligible, selected items only. CSV distinguishes manual entries and carries revision IDs', () => {
    const form = makeForm()
    const run = () => {
      const data = ownerReport(sample, sample, form)
      return report(data,data.campaigns[0],{metric:'deliveries',definition:'Reel',from:'2026-06-01',to:'2026-06-05'})!
    }
    const result = run()
    expect(result.rows.map(r => [r.id, r.place, r.paid])).toEqual([['studio-a',1,45000],['studio-b',null,null]])
    const exported = csv(result, 'en')
    for (const part of ['Manually recorded payments', 'Manual selection', 'offer-1 v2', 'one · v3', 'FILE A'])
      expect(exported).toContain(part)
    form.delete('checked:one')
    expect(run().total).toBeNull()
  })
  it('rejects stale access, stale revisions, duplicate partner IDs, missing approval and missing dates', () => {
    for (const changes of [{organizationId:'new'},{rows:[{...row,contractVersion:4},sample.rows[1]]}])
      expect(() => ownerReport(sample,{...sample,...changes},makeForm())).toThrow()
    for (const field of ['campaign','offer-1','approved','day:one']) {
      const form = makeForm()
      form.delete(field)
      expect(() => ownerReport(sample,sample,form)).toThrow()
    }
    const duplicate = makeForm()
    duplicate.set('offer-2','STUDIO-A')
    expect(() => ownerReport(sample,sample,duplicate)).toThrow()
  })
})
