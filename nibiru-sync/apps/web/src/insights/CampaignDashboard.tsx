import { useState } from 'react'
import { ChartNoAxesColumn, ChevronRight, Download, Trophy } from 'lucide-react'
import { Badge } from '../hub/Common'
import { describe, downloadReport, euros, evidence } from './csv'
import { labels, reportLabels, type Language } from './labels'
import { OwnerReview } from './OwnerReview'
import { definitions, report, type Metric, type Report } from './report'
import { readModules, readSources, type ModuleReaders, type Sources } from './sources'
import './insights.css'

function Ranking({ result, lang }: { result: Report; lang: Language }) {
  const l = reportLabels(lang, result.mode)
  const d = describe(result, lang)
  const ranked = result.rows.filter(row => row.place !== null)
  const missing = result.rows.filter(row => row.place === null)

  function partner(row: Report['rows'][number]) {
    const unit = row.value === 1 ? (result.filter.metric === 'orders' ? l.order : l.delivery) : d.unit
    return <details key={row.id} className="ins-partner">
      <summary>
        {row.place !== null && <b>#{row.place}</b>}
        <Badge name={row.name} />
        <span className="ins-name">{row.name}<small>ID · {row.id}</small></span>
        <strong>{row.value === null ? l.empty : row.value + ' ' + unit}</strong>
        <ChevronRight size={17} aria-hidden />
      </summary>
      {row.value !== null && <p className="nb-small">{l.source} · {row.sources.join(' / ')}
        <br />{l.updated} · <time>{row.updated}</time></p>}
      <div className="ins-proof">
        <h4>{l.details} · {row.value ?? l.empty}</h4>
        {row.items.map(item => <p key={item.id}>{evidence(item)}</p>)}
        <h4>{l.paid} · {euros(row.paid, lang)}</h4>
        {row.expenses.map(p => <p key={p.id}>{evidence(p)} · {euros(p.centsEUR, lang)}</p>)}
      </div>
    </details>
  }

  return <>
    <div className="ins-totals" aria-live="polite">
      <div>{d.metric}<strong>{result.total ?? l.empty}</strong></div>
      <div>{l.paid}<strong>{euros(result.paid, lang)}</strong></div>
    </div>
    <div className="nb-destination-panel">
      <h3 className="nb-destination-title"><Trophy size={20} aria-hidden />{l.ranking} · {d.metric}</h3>
      <p>{result.campaign.name} · {d.period}<br/>
        {l.definition} · {d.definition} · {l.unit} · {d.unit}</p>
      <p className="nb-small">{result.filter.metric === 'orders' ? l.attributed : l.counted} {l.dates}</p>
      {ranked.length ? <ol aria-label={l.ranking}>
        {ranked.map(row => <li key={row.id}>{partner(row)}</li>)}
      </ol> : <p role="status">{l.empty}</p>}
      {missing.length > 0 && <div>
        <h4>{l.out}</h4>
        {missing.map(partner)}
      </div>}
      <button type="button" className="nb-button" disabled={!result.rows.length}
        onClick={() => downloadReport(result, lang)}>
        <Download size={18} aria-hidden />{l.download}
      </button>
    </div>
  </>
}

export function Campaigns({ data, lang }: { data: Sources; lang: Language }) {
  const l = reportLabels(lang, data.mode)
  const [id, setId] = useState(data.campaigns[0]?.id)
  const [metric, setMetric] = useState<Metric>('deliveries')
  const [choice, setChoice] = useState('')
  const [start, setStart] = useState<string>()
  const [end, setEnd] = useState<string>()
  const campaign = data.campaigns.find(c => c.id === id)
  if (!campaign) return <p role="status">{l.empty}</p>
  const options = definitions(data, id, metric)
  const definition = options.includes(choice) ? choice : options[0] ?? ''
  const from = start ?? campaign.from
  const to = end ?? campaign.to
  const result = report(data, campaign, { metric, definition, from, to })
  function reset() { setStart(undefined); setEnd(undefined) }
  return <>
    <div className="ins-controls">
      {data.mode !== 'owner' && <>
      <label>{l.campaign}
        <select className="nb-input" value={id} onChange={event => {
          setId(event.target.value); setChoice(''); reset()
        }}>
          {data.campaigns.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label>{l.metric}
        <select className="nb-input" value={metric} onChange={event => {
          setMetric(event.target.value as Metric); setChoice('')
        }}>
          <option value="deliveries">{l.deliveries}</option>
          <option value="orders">{l.orders}</option>
        </select>
      </label>
      <label>{l.definition}
        <select className="nb-input" value={definition} disabled={!options.length} onChange={event => setChoice(event.target.value)}>
          {!options.length && <option value="">{l.empty}</option>}
          {options.map(value => <option key={value} value={value}>
            {metric === 'orders' && (value === 'code' || value === 'utm') ? l[value] : value}
          </option>)}
        </select>
      </label>
      </>}
      <details className="ins-dates">
        <summary>{lang === 'ro' ? 'Perioadă' : 'Period'} · {from} / {to}<ChevronRight aria-hidden size={18}/></summary>
        <div className="ins-period">
        <label>{l.from}<input className="nb-input" type="date" value={from} onChange={event => setStart(event.target.value)} /></label>
        <label>{l.to}<input className="nb-input" type="date" value={to} onChange={event => setEnd(event.target.value)} /></label>
      </div>
        <button className="nb-button" type="button" onClick={reset}>{l.reset}</button>
      </details>
    </div>
    {result ? <Ranking key={JSON.stringify([id, metric, definition, from, to])} result={result} lang={lang} />
      : <p className="nb-alert" role="alert">{l.invalid}</p>}
  </>
}

export function CampaignDashboard({ preview, modules, lang = 'ro' }: {
  preview: boolean; modules?: ModuleReaders; lang?: Language
}) {
  const [data, setData] = useState<Sources>()
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle')
  const l = !modules && !preview ? reportLabels(lang, 'owner') : labels[lang]
  async function load() {
    setData(undefined)
    setState('loading')
    try {
      if (preview) setData(readSources((await import('./fixtures/preview')).example, 'preview'))
      else if (modules) setData(await readModules(modules))
      setState('idle')
    } catch { setState('error') }
  }
  return <details className="insights" lang={lang}>
    <summary><ChartNoAxesColumn aria-hidden size={21}/>{l.title}<ChevronRight aria-hidden size={18}/></summary>
    <div className="ins-content">
      <span className="nb-kicker">{preview ? l.preview : modules ? l.connected : l.live}</span>
      {data ? <>
        <p className="nb-small">{l.org} · {data.organizationId}{data.mode === 'owner' && ' · ' + data.campaigns[0].name}</p>
        <Campaigns data={data} lang={lang} />
        <button type="button" className="nb-button" onClick={() => setData(undefined)}>{l.clear}</button>
      </> : state === 'loading' ? <p role="status">{l.loading}</p> : <>
        {state === 'error' ? <p role="alert" className="nb-alert">{modules ? l.unavailable : l.error}</p> : <p role="status">{l.empty}</p>}
        {preview || modules ? <button type="button" className="nb-button" onClick={() => load()}>{preview ? l.load : l.refresh}</button>
          : <OwnerReview ready={setData} lang={lang}/>}
      </>}
    </div>
  </details>
}
