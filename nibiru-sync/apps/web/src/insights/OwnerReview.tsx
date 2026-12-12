import { useState, type FormEvent } from 'react'
import { ownerKey } from '../partners/connectTools'
import { ownerReport, snapshot, type Snapshot } from './ownerSnapshot'
import { euros } from './csv'
import type { Language } from './labels'
import type { Sources } from './sources'

const idPattern = '[A-Za-z0-9][A-Za-z0-9._\\-]{0,47}'

export function OwnerReview({ lang, ready }: { lang: Language; ready: (data: Sources) => void }) {
  const t = (ro: string, en: string) => lang === 'ro' ? ro : en
  const [tokens, setTokens] = useState<string[]>([])
  const [data, setData] = useState<Snapshot>()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<'links'|'review'|'stale'>()
  function reset() { setTokens([]); setData(undefined); setProblem(undefined) }
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const token = ownerKey(String(new FormData(event.currentTarget).get('link')), new URL(window.location.href))
    event.currentTarget.reset()
    if (!token || tokens.includes(token)) { setProblem('links'); return }
    const next = [...tokens, token]
    setBusy(true); setProblem(undefined)
    try { setData(await snapshot(next)); setTokens(next) }
    catch { reset(); setProblem('links') }
    finally { setBusy(false) }
  }
  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!data) return
    const fields = new FormData(event.currentTarget)
    try { ownerReport(data, data, fields) }
    catch { setProblem('review'); return }
    setBusy(true)
    try { ready(ownerReport(data, await snapshot(tokens), fields)) }
    catch { reset(); setProblem('stale') }
    finally { setBusy(false) }
  }
  return <>
    <p className="nb-small">{t('Adaugă întâi linkurile tale de administrare pentru contractele din aceeași campanie. Un link per partener, maximum 10. Selecția rămâne doar aici.',
      'First add your management links for contracts in the same campaign. One link per partner, up to 10. Your selection stays on this page.')}</p>
    {tokens.length < 10 && <form className="ins-controls" onSubmit={add}>
      <label>{t('Link de administrare', 'Management link')}
        <input type="password" className="nb-input" name="link" autoComplete="off" required disabled={busy} placeholder="https://…/#manage=…" />
      </label>
      <button type="submit" className="nb-button" disabled={busy}>{t('Adaugă un partener', 'Add partner')}</button>
    </form>}
    {busy && <p role="status">{t('Verificăm accesul…', 'Checking access…')}</p>}
    {problem && <p className="nb-alert" role="alert">{problem === 'review'
      ? t('Verifică ID-urile distincte și datele livrărilor bifate.', 'Check unique IDs and dates for selected deliveries.')
      : problem === 'stale' ? t('Datele sau accesul s-au schimbat. Reia selecția.', 'Data or access changed. Select the links again.')
        : t('Folosește linkuri distincte, pentru ofertele tale curente cu contract neînchis în organizația ta.',
          'Use distinct links for your latest offers with active contract records in your organization.')}</p>}
    {data && <form className="ins-controls" key={data.asOf} onSubmit={review}>
      <p className="nb-small">{t('Organizație', 'Organization')} · {data.organizationId}</p>
      <label>{t('ID campanie', 'Campaign ID')}
        <input className="nb-input" name="campaign" placeholder="project-01" required pattern={idPattern} maxLength={48} />
      </label>
      <label>{t('Format comun pentru livrabilele bifate', 'Common format for selected deliverables')}
        <select className="nb-input" name="format" defaultValue="" required>
          <option value="" disabled>{t('Alege formatul', 'Select a format')}</option>
          {['Video', 'Reel', 'Story', 'Live', 'Post', 'Podcast'].map(x => <option key={x}>{x}</option>)}
          <option value="none">{t('Doar plăți', 'Payments only')}</option>
        </select>
      </label>
      {data.rows.map(row => <div key={row.opportunityId} className="nb-destination-panel">
        <h4>{row.partner} · {row.title}</h4>
        <span className="nb-small">{row.opportunityId} v{row.offerVersion} · Contract v{row.contractVersion}</span>
        <label>{t('ID partener', 'Partner ID')}
          <input className="nb-input" required name={row.opportunityId} pattern={idPattern} maxLength={48} placeholder="partner-01" />
        </label>
        {row.items.map((item, index) => <div className="ins-proof" key={index}>
          {item.eligible ? <>
            <label className="ins-confirm"><input type="checkbox" name={'checked:' + item.id}/>
              {t('Am verificat', 'I verified')}: {item.description} · {item.quantity} {item.unit}</label>
            <span className="nb-small">{item.reference}</span>
            <label>{t('Data livrării', 'Delivery date')}<input className="nb-input" type="date" name={'day:' + item.id} max={data.asOf.slice(0,10)} /></label>
          </> : <span className="nb-small">{item.description} · {t('Nu intră în clasament. Verifică obligația și dovada unică.', 'Not ranked. Check the obligation and its single piece of evidence.')}</span>}
        </div>)}
        {row.expenses.map(p => <span className="nb-small" key={p.id}>{t('Plată manuală', 'Manual payment')} · {p.day} · {euros(p.centsEUR, lang)}</span>)}
      </div>)}
      <label className="ins-confirm"><input type="checkbox" required name="approved"/>
        {t('Confirm campania, partenerii distincți și că livrabilele bifate au același format și dovezi fără suprapuneri. Doar pentru acest raport.',
          'I confirm the campaign, distinct partners and that selected deliverables share a format with no overlapping evidence. For this report only.')}</label>
      <button className="nb-button nb-primary" disabled={busy} type="submit">{t('Generează raportul privat', 'Create private report')}</button>
      <button className="nb-button" disabled={busy} type="button" onClick={reset}>{t('Șterge selecția', 'Clear selection')}</button>
    </form>}
  </>
}
