import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  CalendarPlus,
  Download,
  FileText,
  Info,
  Paperclip,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react'
import { Badge } from '../hub/Common'
import { download, norm } from '../hub/model'
import { formatEur as eur } from '../engine/pricing'
import { proposalToMarkdown, type Proposal } from '../engine/proposal'
import { assess, lastMeeting, latest, nameOf, phases, type Thread } from './model'
import { unread, type Hub } from './useConnect'
import { Assistant, EmailForm, Offer, Schedule } from './Forms'
import { ics } from './helpers'
import './connect.css'

const when = (ms: number) =>
  new Date(ms).toLocaleString('ro-RO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
const labels = {
  message: 'Mesaj',
  offer: 'Propunere',
  counter: 'Contraofertă',
  accept: 'Propunere acceptată',
  decline: 'Propunere refuzată',
  changes: 'Modificări solicitate',
  meeting: 'Întâlnire',
  attend: 'Întâlnire acceptată',
  file: 'Fișier',
  email: 'SMTP · livrare neconfirmată',
}
function Terms({ p }: { p: Proposal }) {
  return (
    <>
      <strong>{p.moment.title}</strong>
      <small>
        {p.moment.talent} · {p.moment.eventName}
      </small>
      <dl>
        <dt>Tarif de bază</dt>
        <dd>{eur(p.price.baseEur)}</dd>
        <dt>{p.price.rightsLabel}</dt>
        <dd>{eur(p.price.rightsEur)}</dd>
        <dt>Exclusivitate</dt>
        <dd>{eur(p.price.exclusivityEur)}</dd>
        <dt>Total</dt>
        <dd>
          <strong>{eur(p.price.totalEur)}</strong>
        </dd>
      </dl>
    </>
  )
}
export function Connect({ h }: { h: Hub }) {
  const [q, set] = useState(''),
    [phase, filter] = useState(''),
    [info, details] = useState(false)
  const t = h.active
  const items = h.threads
    .filter(
      (x) =>
        (!phase || phase === x.phase) &&
        norm(
          [
            nameOf(x),
            x.c.brief.brandName,
            x.c.proposal.moment.eventName,
            x.c.proposal.moment.title,
            ...x.log.map((e) => e.text),
          ].join(' '),
        ).includes(norm(q)),
    )
    .sort((a, b) => (b.log.at(-1)?.at ?? b.created) - (a.log.at(-1)?.at ?? a.created))
  useEffect(() => {
    if (!t && items.length && matchMedia('(min-width: 901px)').matches) h.select(items[0].id)
  }, [t, items, h])
  useEffect(() => {
    if (t && unread(t) && !info && !h.busy && !h.error) void h.send({ kind: 'read', target: t.log.length })
  }, [t, info, h])
  const p = t?.c.proposal
  return (
    <section className={'connect ' + (info ? 'showInfo' : t ? 'showChat' : 'showList')}>
      <aside className="inbox">
        <div className="connectFilters">
          <h2>Connect Hub</h2>
          <label>
            <Search size={16} />
            <input
              aria-label="Caută conversații"
              placeholder="Caută conversații"
              value={q}
              onChange={(e) => set(e.target.value)}
            />
          </label>
          <select aria-label="Etapa negocierii" value={phase} onChange={(e) => filter(e.target.value)}>
            <option value="">Toate etapele ({h.threads.length})</option>
            {phases.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        {items.map((x) => {
          const last = x.log.at(-1)
          return (
            <button
              className="thread"
              key={x.id}
              aria-current={x.id === t?.id || undefined}
              onClick={() => {
                h.fail('')
                h.select(x.id)
                details(false)
              }}
            >
              <Badge name={nameOf(x)} />
              <span>
                <b>
                  {nameOf(x)}
                  {unread(x) > 0 && <em>{unread(x)}</em>}
                </b>
                <small>
                  {x.external ? 'E-mail · ' : ''}
                  {x.phase}
                </small>
                <span>{last?.text || (last ? labels[last.kind] : x.c.proposal.moment.title)}</span>
              </span>
            </button>
          )
        })}
        {!items.length && (
          <p>{h.loading ? 'Se încarcă…' : 'Nicio conversație. Pornește din Potriviri sau Campanii.'}</p>
        )}
        {!t && h.error && <p role="alert">{h.error}</p>}
      </aside>
      {t && p ? (
        <>
          <Chat key={t.id} h={h} t={t} info={() => details(true)} />
          <aside className="deal">
            <button className="compactOnly" onClick={() => details(false)}>
              <ArrowLeft size={18} /> Conversație
            </button>
            <div className="line">
              <Badge name={nameOf(t)} />
              <div>
                <b>{nameOf(t)}</b>
                <small>
                  {t.external
                    ? 'E-mail extern'
                    : !t.mine
                      ? t.role
                      : t.partner === p.moment.eventName
                        ? 'Festival'
                        : t.role === 'Brand'
                          ? 'Artist / Creator'
                          : 'Brand'}
                </small>
              </div>
            </div>
            <h3>Campanie</h3>
            <b>{p.brand.name}</b>
            <small>
              {p.moment.city} · {p.moment.date}
            </small>
            <small>
              {t.c.brief.dateFrom} → {t.c.brief.dateTo}
            </small>
            {t.mine && Number.isFinite(t.c.brief.budgetEur) && <p>Buget intern · {eur(t.c.brief.budgetEur)}</p>}
            <h3>Condiții comerciale</h3>
            <Terms p={p} />
            <small>{p.exclusivity.enabled ? 'Exclusivitate · ' + p.brand.category : 'Fără exclusivitate'}</small>
            <p>
              {assess(t.role, t.c.brief, t.c.momentId).status === 'ELIGIBLE' ? (
                <b className="eligible">✓ Eligibil</b>
              ) : (
                'Neeligibil'
              )}
            </p>
            {p.sections.length > 0 && (
              <button onClick={() => download('propunere.md', proposalToMarkdown(p))}>
                <Download size={15} /> Descarcă propunerea
              </button>
            )}
            <details>
              <summary>Istoric negociere</summary>
              <p>{when(t.created)} · Discovered</p>
              {t.log.map((e, i) => (
                <p key={i}>
                  {when(e.at)} · {labels[e.kind]} {e.version ? 'v' + e.version : ''} · {e.phase}
                </p>
              ))}
            </details>
          </aside>
        </>
      ) : (
        <p>Alege o conversație.</p>
      )}
    </section>
  )
}
function Chat({ h, t, info }: { h: Hub; t: Thread; info: () => void }) {
  const [draft, edit] = useState(''),
    [modal, show] = useState(''),
    [dismiss, hide] = useState(() => {
      try {
        return Number(sessionStorage.getItem('follow:' + t.id))
      } catch {
        return 0
      }
    }),
    [file, attach] = useState<File>()
  const log = useRef<HTMLDivElement>(null)
  const prev = latest(t),
    last = t.log.at(-1),
    meeting = lastMeeting(t),
    closed = ['Accepted', 'Declined'].includes(t.phase)
  const incoming = prev && prev.owner !== t.mine && ['Proposal Sent', 'Counteroffer Received'].includes(t.phase)
  const props = { h, t, close: () => show('') }
  const [now, tick] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => tick(Date.now()), 60000)
    return () => clearInterval(timer)
  }, [])
  const follow =
    last && last.owner === t.mine && !closed && dismiss !== last.at && (!h.auth || now - last.at > 48 * 3600000)
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [t.log.length])
  const submit = async () => {
    try {
      if (file) {
        if (!/^[\p{L}\p{N}_ -]{1,80}\.txt$/u.test(file.name) || file.size > 16000)
          throw Error('Fișier .txt de maximum 16 KB necesar.')
        const body = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
        if (
          !body.trim() ||
          Array.from(body).some((c) => c.charCodeAt(0) < 32 && ![9, 10, 13].includes(c.charCodeAt(0)))
        )
          throw Error('Text invalid')
        if (await h.send({ kind: 'file', file: { name: file.name, body }, text: draft })) {
          attach(undefined)
          edit('')
        }
      } else if (draft.trim() && (await h.send({ kind: 'message', text: draft.trim() }))) edit('')
    } catch {
      h.fail('Folosește un fișier .txt UTF-8 de maximum 16 KB, cu nume simplu.')
    }
  }
  return (
    <div className="chat">
      <header>
        <button aria-label="Conversații" className="compactOnly" onClick={() => h.select('')}>
          <ArrowLeft size={19} />
        </button>
        <div>
          <b>{nameOf(t)}</b>
          <small>{t.phase}</small>
        </div>
        <small>{h.auth ? '' : t.external ? 'E-mail real' : 'Demo · simulare'}</small>
        <button aria-label="Detalii partener" className="compactOnly" onClick={info}>
          <Info size={20} />
        </button>
      </header>
      {h.error && <p role="alert">{h.error}</p>}
      <div className="transcript" ref={log} role="log">
        {!last && !t.external && (
          <p>Începe discuția despre {t.c.proposal.moment.title}. Poți pregăti primul mesaj cu asistentul AI.</p>
        )}
        {t.log.map((e, i) => {
          const mine = e.owner === t.mine,
            m = e.meeting,
            p = e.offer
          return (
            <article key={i} className={mine ? 'out' : ''}>
              <small>
                {mine ? 'Tu' : nameOf(t)} · {when(e.at)}
                {!h.auth ? ' · Simulat' : ''}
              </small>
              <div className="bubble">
                {!['message', 'file'].includes(e.kind) && (
                  <h4>
                    {labels[e.kind]} {e.version ? '· v' + e.version : ''}
                  </h4>
                )}
                {e.text && <div>{e.text}</div>}
                {e.file && (
                  <button onClick={() => download(e.file!.name, e.file!.body)}>
                    <Download size={15} />
                    {e.file.name}
                  </button>
                )}
                {p && (
                  <>
                    <Terms p={p} />
                    <details>
                      <summary>Livrabile și condiții</summary>
                      {p.sections.map((s, j) => (
                        <p key={j}>
                          {s.title} · {s.body}
                        </p>
                      ))}
                    </details>
                    <button onClick={() => download('oferta-v' + e.version + '.md', proposalToMarkdown(p))}>
                      <Download size={16} /> Descarcă v{e.version}
                    </button>
                    {prev === e && incoming && (
                      <>
                        <small>Acceptarea schimbă etapa colaborării. Nu constituie semnătură electronică.</small>
                        <div className="choices">
                          <button
                            className="primary"
                            onClick={() => h.send({ kind: 'accept', target: e.version })}
                          >
                            Acceptă
                          </button>
                          <button onClick={() => show('counter')}>Contraofertă</button>
                          <button
                            onClick={() => {
                              const text = prompt('Ce dorești să modifici?')
                              if (text?.trim()) void h.send({ kind: 'changes', text, target: e.version })
                            }}
                          >
                            Cere modificări
                          </button>
                          <button onClick={() => h.send({ kind: 'decline', target: e.version })}>Refuză</button>
                        </div>
                      </>
                    )}
                  </>
                )}
                {m && (
                  <>
                    <b>{m.title}</b>
                    <p>
                      {new Date(m.start).toLocaleString('ro-RO')} · {m.minutes} min
                    </p>
                    {m.url && (
                      <a href={m.url} target="_blank" rel="noreferrer">
                        Link întâlnire
                      </a>
                    )}
                    <p>{m.notes}</p>
                    <button onClick={() => download('intalnire.ics', ics(m, t.id + '-' + i), 'text/calendar')}>
                      Descarcă ICS
                    </button>
                    {!mine && i === meeting && !t.log.slice(i).some((x) => x.kind === 'attend') && (
                      <div className="choices">
                        <button onClick={() => h.send({ kind: 'attend', target: i })}>Acceptă</button>
                        <button onClick={() => show('reschedule')}>Altă oră</button>
                      </div>
                    )}
                  </>
                )}
              </div>
            </article>
          )
        })}
        {t.external && <EmailForm h={h} t={t} draft={draft} edit={edit} assist={() => show('ai')} />}
      </div>
      {!t.external && (
        <div className="composer">
          {follow && (
            <div className="between">
              <button onClick={() => show('follow')}>Pregătește o revenire</button>
              <button
                aria-label="Ignoră"
                onClick={() => {
                  hide(last.at)
                  try {
                    sessionStorage.setItem('follow:' + t.id, String(last.at))
                  } catch {
                    /* private mode */
                  }
                }}
              >
                <X size={15} />
              </button>
            </div>
          )}
          <div className="choices">
            <button onClick={() => show('ai')}>
              <Sparkles size={16} />
              Asistent AI
            </button>
            {!closed && !incoming && (
              <button onClick={() => show('offer')}>
                <FileText size={16} />
                {prev ? 'Revizuiește' : 'Propunere'}
              </button>
            )}
            <button onClick={() => show('meeting')}>
              <CalendarPlus size={16} />
              Întâlnire
            </button>
          </div>
          {file && <button onClick={() => attach(undefined)}>{file.name} ×</button>}
          <div className="write">
            <label title="Atașează TXT · 16 KB">
              <Paperclip size={18} />
              <input
                aria-label="Atașament TXT"
                className="sr-only"
                type="file"
                accept=".txt"
                onChange={(e) => {
                  attach(e.target.files?.[0])
                  e.target.value = ''
                }}
              />
            </label>
            <textarea
              rows={2}
              placeholder="Scrie un mesaj…"
              maxLength={4000}
              value={draft}
              onChange={(e) => edit(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  void submit()
                }
              }}
            />
            <button
              className="primary"
              aria-label="Trimite mesaj"
              disabled={h.busy || (!draft.trim() && !file)}
              onClick={submit}
            >
              <Send size={18} />
            </button>
          </div>
        </div>
      )}
      {['ai', 'follow'].includes(modal) && (
        <Assistant {...props} follow={modal === 'follow'} insert={(s) => edit(draft ? draft + '\n' + s : s)} />
      )}
      {['offer', 'counter'].includes(modal) && <Offer {...props} counter={modal === 'counter'} />}
      {['meeting', 'reschedule'].includes(modal) && (
        <Schedule {...props} previous={modal === 'reschedule' ? t.log[meeting]?.meeting : undefined} />
      )}
    </div>
  )
}
