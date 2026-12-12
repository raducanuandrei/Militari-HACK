import { Contacts } from '../connect/useConnect'
import { Contact } from '../connect/Contact'
import { useContext } from 'react'
import { useState } from 'react'
import { ArrowRight, Plus, Download, CalendarDays, Activity, ChartNoAxesColumn } from 'lucide-react'
import {
  type Account,
  type Panel,
  type Campaign,
  type Stage,
  stages,
  norm,
  download,
  ranking,
  asMetric,
} from './model'
import { Totals, Badge, Modal } from './Common'
import { formatEur } from '../engine/pricing'
import { formatDate } from '../engine/labels'
import { proposalToMarkdown } from '../engine/proposal'
import { Channels } from './Rank'

export function Campaigns({
  account,
  home,
  navigate,
  reopen,
  update,
  initial,
}: {
  account: Account
  home: boolean
  navigate: (page: Panel) => void
  reopen: (c?: Campaign, edit?: boolean) => void
  update: (p: Partial<Account>, msg: string) => void
  initial: string
}) {
  const { threads } = useContext(Contacts)
  const [query, setQuery] = useState(initial)
  const [filter, setFilter] = useState('')
  const [detail, setDetail] = useState<Campaign>()
  const items = account.campaigns.filter(
    (c) =>
      (!filter || c.stage === filter) &&
      norm(
        [c.brief.brandName, c.proposal.moment.talent, c.proposal.moment.title, c.proposal.moment.eventName].join(
          ' ',
        ),
      ).includes(norm(query)),
  )
  const rows = ranking('emv', '', 0, '')
  const change = (c: Campaign, stage: Stage) =>
    update(
      { campaigns: account.campaigns.map((i) => (i.id === c.id ? { ...i, stage } : i)) },
      c.brief.brandName + ' · ' + stage,
    )
  return (
    <section className="hub flow">
      <div className="between wrap">
        <div>
          <p className="kicker">{account.identity.name} · 2027</p>
          <h1>{home ? 'Sumarul parteneriatelor' : 'Campanii'}</h1>
        </div>
        <button className="btn btn--primary" onClick={() => reopen()}>
          <Plus size={19} />
          Campanie nouă
        </button>
      </div>
      <Totals account={account} />
      {home && (
        <div className="twins">
          <div className="card flow">
            <div className="between">
              <h2>
                <Activity />
                Sponsori · 2026
              </h2>
              <button className="square" aria-label="Deschide clasamentul" onClick={() => navigate('rank')}>
                <ArrowRight />
              </button>
            </div>
            {rows.slice(0, 3).map((r, i) => (
              <div className="line" key={r.name}>
                <Badge name={r.name} />
                <span className="grow">
                  {i + 1}. {r.name}
                  <small>{r.zone}</small>
                </span>
                <b>{asMetric(r.emv, 'emv')} EMV</b>
              </div>
            ))}
          </div>
          <Channels rows={rows} />
        </div>
      )}
      {home ? (
        <div className="between">
          <h2>
            <CalendarDays />
            Campanii recente
          </h2>
          <button className="btn btn--plain" onClick={() => navigate('campaigns')}>
            Vezi toate
          </button>
        </div>
      ) : (
        <div className="line wrap">
          <input
            className="input grow"
            aria-label="Caută în campanii"
            type="search"
            placeholder="Brand, artist sau festival"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="input"
            value={filter}
            aria-label="Stare campanie"
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Toate stările</option>
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      )}
      {!items.length && <p className="card">Nu există campanii pentru aceste filtre.</p>}
      {items.slice(0, home ? 3 : items.length).map((c) => (
        <article className="card line wrap campaign" key={c.id}>
          <Badge name={c.brief.brandName} />
          <div className="grow">
            <h3>
              {c.brief.brandName} × {c.proposal.moment.talent}
            </h3>
            <small>
              {c.proposal.moment.eventName} · {formatDate(c.proposal.moment.date)} · {c.proposal.moment.title}
            </small>
          </div>
          <b>{formatEur(c.proposal.price.totalEur)}</b>
          <select
            className="input"
            aria-label={'Stare ' + c.brief.brandName}
            value={c.stage}
            onChange={(e) => change(c, e.target.value as Stage)}
          >
            {stages.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          {threads
            .filter((t) => t.c.id === c.id)
            .map((t) => (
              <small key={t.id}>Connect · {t.phase}</small>
            ))}
          <button className="btn btn--plain" onClick={() => setDetail(c)}>
            Detalii <ArrowRight size={16} />
          </button>
        </article>
      ))}
      {!home && <small>Schimbarea stării actualizează bugetul din sumar. Datele demo sunt locale.</small>}
      {home && (
        <div className="card flow">
          <h2>
            <ChartNoAxesColumn />
            Activitate recentă
          </h2>
          {account.history.slice(0, 3).map((s, i) => (
            <p key={i}>{s}</p>
          ))}
        </div>
      )}
      {detail && (
        <Modal
          title={detail.brief.brandName + ' × ' + detail.proposal.moment.talent}
          close={() => setDetail(undefined)}
        >
          <p>
            {detail.proposal.moment.eventName} · {formatDate(detail.proposal.moment.date)} ·{' '}
            {formatEur(detail.proposal.price.totalEur)}
          </p>
          <div className="line wrap">
            <Contact c={detail} />
            <button className="btn btn--secondary" onClick={() => reopen(detail, true)}>
              Editează propunerea
            </button>
            <button className="btn btn--plain" onClick={() => reopen(detail)}>
              Reia comparația
            </button>
            <button
              className="btn btn--plain"
              onClick={() => download('propunere.md', proposalToMarkdown(detail.proposal), 'text/markdown')}
            >
              <Download size={16} />
              Propunere
            </button>
          </div>
          <small>
            Editează textul pentru a actualiza campania. Reia comparația pentru a crea o ofertă separată.
          </small>
          {detail.proposal.sections.map((s) => (
            <div key={s.title}>
              <h3>{s.title}</h3>
              <p className="copy">{s.body}</p>
            </div>
          ))}
        </Modal>
      )}
    </section>
  )
}
