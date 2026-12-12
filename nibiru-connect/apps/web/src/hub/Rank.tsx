import { Contact } from '../connect/Contact'
import type { Campaign } from './model'
import { useState } from 'react'
import { Trophy, ArrowUpRight, Download, ChartNoAxesColumn, TrendingUp } from 'lucide-react'
import { Modal, Badge } from './Common'
import {
  ranking,
  metrics,
  type Metric,
  type Sponsor,
  events,
  download,
  csv,
  asMetric,
  compact,
  distribution,
  norm,
} from './model'
import { formatEur } from '../engine/pricing'
import { demoDataset } from '../data/demo/dataset'

const delta = (n: number) => (n > 0 ? '+' : '') + n + '%'
const duration = (m: number) => Math.floor(m / 60) + 'h ' + (m % 60) + 'm'
export function Channels({ rows }: { rows: Sponsor[] }) {
  return (
    <div className="card flow">
      <h3>
        <ChartNoAxesColumn /> Valoare media pe canal
      </h3>
      {distribution(rows).map(({ channel, share }) => (
        <div key={channel}>
          <div className="between">
            <span>{channel}</span>
            <b>{share.toFixed(1).replace('.', ',')}%</b>
          </div>
          <progress max="100" value={share} />
        </div>
      ))}
    </div>
  )
}
export function Rank({ campaigns, initial = '' }: { campaigns: Campaign[]; initial?: string }) {
  const [talents, setTalents] = useState(demoDataset.talents.some((t) => t.name === initial))
  const [q, setQ] = useState(initial)
  const [metric, setMetric] = useState<Metric>('emv')
  const [event, setEvent] = useState('')
  const [day, setDay] = useState(0)
  const [detail, setDetail] = useState<Sponsor>()
  const [type, setType] = useState('')
  const [sort, setSort] = useState('followersTotal' as 'followersTotal' | 'posts12m')
  const roster = demoDataset.talents
    .filter((t) => (!type || t.kind === type) && norm(t.name).includes(norm(q)))
    .sort((a, b) => b[sort] - a[sort])
  const rows = ranking(metric, event, day, q)
  return (
    <section className="hub flow">
      <div className="between wrap">
        <div>
          <p className="kicker">RAPORT · SEZON 2026</p>
          <h1>Clasament {talents ? 'talente' : 'sponsori și parteneri'}</h1>
        </div>
        <div className="switcher">
          {['Sponsori', 'Talente'].map((s, i) => (
            <button
              key={s}
              aria-pressed={talents === !!i}
              onClick={() => {
                setTalents(!!i)
                setQ('')
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="line wrap">
        {talents ? (
          <>
            <select
              className="input"
              aria-label="Tip talent"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">Toți</option>
              <option value="artist">Artiști</option>
              <option value="creator">Creatori</option>
            </select>
            <select
              aria-label="Ordonează după"
              className="input"
              value={sort}
              onChange={(e) => setSort(e.target.value as typeof sort)}
            >
              <option value="followersTotal">Urmăritori</option>
              <option value="posts12m">Materiale</option>
            </select>
          </>
        ) : (
          <>
            <select
              aria-label="Festival"
              className="input"
              value={event}
              onChange={(e) => setEvent(e.target.value)}
            >
              <option value="">Toate festivalurile</option>
              {events.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <div className="switcher">
              {(Object.keys(metrics) as Metric[]).map((k) => (
                <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>
                  {k === 'emv' ? 'EMV' : metrics[k]}
                </button>
              ))}
            </div>
            <select
              className="input"
              aria-label="Perioada raportului"
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
            >
              <option value="0">Toate zilele</option>
              {[1, 2, 3].map((d) => (
                <option key={d} value={d}>
                  Ziua {d}
                </option>
              ))}
            </select>
          </>
        )}
        <input
          type="search"
          className="input grow"
          aria-label="Filtrează clasamentul"
          placeholder={talents ? 'Caută un talent' : 'Caută sponsor sau zonă'}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {!talents && (
          <button
            className="btn btn--plain"
            disabled={!rows.length}
            onClick={() => download('nibiru-clasament.csv', csv(rows, day), 'text/csv')}
          >
            <Download size={17} />
            Exportă CSV
          </button>
        )}
      </div>
      {talents ? (
        <ol className="ranking">
          {roster.map((t, i) => (
            <li key={t.id}>
              <b>#{i + 1}</b>
              <strong>
                {t.name}
                <small>{t.kind}</small>
              </strong>
              <span>
                {t.followersTotal.toLocaleString('ro')}
                <small>urmăritori</small>
              </span>
              <span>
                {t.posts12m}
                <small>în 12 luni</small>
              </span>
            </li>
          ))}
        </ol>
      ) : (
        rows.length > 0 && (
          <>
            <div className="podium">
              {rows.slice(0, 3).map((r, i) => (
                <button className="card flow" key={r.name} onClick={() => setDetail(r)}>
                  <div className="between">
                    <span className="kicker">LOC {i + 1}</span>
                    <Trophy size={17} />
                  </div>
                  <div className="line">
                    <Badge name={r.name} />
                    <span>
                      <strong>{r.name}</strong>
                      <small>{r.category}</small>
                    </span>
                  </div>
                  <b className="big">{asMetric(r[metric], metric)}</b>
                  <small>
                    {r.zone} · {r.event}
                  </small>
                </button>
              ))}
            </div>
            <div className="columns">
              <div className="card table">
                <div className="rankrow captions">
                  {['#', 'Sponsor și zonă', 'Afișări', 'Ecran', 'EMV', 'ROI', 'Trend'].map((h) => (
                    <span key={h}>{h}</span>
                  ))}
                </div>
                {rows.map((r, i) => (
                  <button key={r.name} className="rankrow" onClick={() => setDetail(r)}>
                    <b>{i + 1}</b>
                    <span>
                      <strong>{r.name}</strong>
                      <small>{r.zone}</small>
                    </span>
                    <span>{compact(r.views)}</span>
                    <span>{duration(r.minutes)}</span>
                    <span>{asMetric(r.emv, 'emv')}</span>
                    <span>{asMetric(r.roi, 'roi')}</span>
                    <b>{delta(r.growth)}</b>
                  </button>
                ))}
              </div>
              <aside className="flow">
                <Channels rows={rows} />
                <div className="card flow">
                  <h3>
                    <TrendingUp /> Cele mai mari creșteri
                  </h3>
                  {[...rows]
                    .sort((a, b) => b.growth - a.growth)
                    .filter((r) => r.growth > 0)
                    .slice(0, 3)
                    .map((r) => (
                      <button key={r.name} className="between flat" onClick={() => setDetail(r)}>
                        {r.name}
                        <b>{delta(r.growth)} ↗</b>
                      </button>
                    ))}
                  {!rows.some((r) => r.growth > 0) && <small>Nicio creștere în perioada aleasă.</small>}
                </div>
              </aside>
            </div>
            <details className="card">
              <summary>Cum se citesc indicatorii?</summary>
              <p>
                EMV estimează valoarea expunerii în media. ROI reprezintă diferența dintre EMV și investiție,
                împărțită la investiție. Pentru o zi se folosește investiția integrală. Trendul compară EMV cu
                perioada anterioară. Toate valorile sunt simulate.
              </p>
            </details>
          </>
        )
      )}
      {!(talents ? roster : rows).length && (
        <div className="card between wrap">
          Niciun rezultat pentru filtrele alese.
          <button
            className="btn btn--plain"
            onClick={() => {
              setQ('')
              setEvent('')
              setType('')
              setDay(0)
            }}
          >
            Resetează filtrele
          </button>
        </div>
      )}
      {detail && (
        <Modal title={detail.name} close={() => setDetail(undefined)}>
          {campaigns
            .filter((c) => c.brief.brandName === detail.name && c.proposal.moment.eventName === detail.event)
            .map((c) => (
              <div key={c.id}>
                {c.proposal.moment.title} <Contact c={c} />
              </div>
            ))}
          <p>
            {detail.event} · {day ? 'Ziua ' + day : 'Toate zilele'}
          </p>
          {Object.entries({
            Activare: detail.zone,
            Canal: detail.channel,
            EMV: formatEur(detail.emv),
            Investiție: formatEur(detail.cost),
            ROI: asMetric(detail.roi, 'roi'),
            Afișări: detail.views.toLocaleString('ro'),
            'Timp pe ecran': duration(detail.minutes),
            Evoluție: delta(detail.growth),
          }).map(([k, v]) => (
            <div className="between" key={k}>
              <span>{k}</span>
              <b>{v}</b>
            </div>
          ))}
          <button
            className="btn btn--plain"
            onClick={() => {
              setEvent(detail.event)
              setQ('')
              setDetail(undefined)
            }}
          >
            Clasamentul festivalului <ArrowUpRight size={16} />
          </button>
        </Modal>
      )}
    </section>
  )
}
