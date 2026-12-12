import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarPlus, ChevronRight, KeyRound, Mail, RefreshCw } from 'lucide-react'
import { ConnectDashboard } from './ConnectDashboard'
import { latestNegotiations, reviewFollowUp } from './connectSummary'
import { GmailOutreach } from './GmailOutreach'
import { OwnerStatus } from './Offer'
import { offerStatus, ownerKey, reminder, summaries, type OfferSummary } from './connectTools'
import './connectInbox.css'

function When({ date }: { date: string }) {
  return <time dateTime={date}>{new Date(date).toLocaleDateString('ro-RO')}</time>
}

function PrivateOffer({ item }: { item: OfferSummary }) {
  const [token, setToken] = useState('')
  const [error, setError] = useState(false)
  function unlock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = new FormData(event.currentTarget).get('link')
    const key = ownerKey(String(value), new URL(window.location.href))
    event.currentTarget.reset()
    setToken(key)
    setError(!key)
  }
  return <details className="nb-thread-fold">
    <summary><KeyRound size={19} aria-hidden />Detalii private<ChevronRight size={18} aria-hidden /></summary>
    <form className="nb-thread-stack" onSubmit={unlock}>
      <label>Linkul tău de administrare
        <input type="password" className="nb-input" name="link" autoComplete="off" required placeholder="https://…/#manage=…" />
      </label>
      <button type="submit" className="nb-button">Deschide răspunsul</button>
      {error && <p className="nb-alert" role="alert">Lipește linkul privat complet, nu invitația partenerului.</p>}
    </form>
    {token && <div className="nib-offer nb-thread-card">
      <OwnerStatus key={token} ownerToken={token} expectedId={item.id} />
    </div>}
  </details>
}

function Reminder({ item }: { item: OfferSummary }) {
  const [notice, setNotice] = useState('')
  function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const when = new Date(String(new FormData(event.currentTarget).get('when')))
    try {
      const file = new Blob([reminder(item, when, new Date())], { type: 'text/calendar;charset=utf-8' })
      const anchor = document.createElement('a')
      anchor.href = URL.createObjectURL(file)
      anchor.download = 'nibiru-connect.ics'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(anchor.href), 15000)
      setNotice('Deschide fișierul .ics pentru a adăuga evenimentul în calendarul tău.')
    } catch { setNotice('Alege o dată viitoare și încearcă din nou.') }
  }
  return <details className="nb-thread-fold">
    <summary><CalendarPlus size={19} aria-hidden />Amintește-mi să revin<ChevronRight size={18} aria-hidden /></summary>
    <form className="nb-thread-stack" onSubmit={download}>
      <label>Data și ora locală<input className="nb-input" type="datetime-local" required name="when" /></label>
      <p className="nb-small">Doar pentru tine. Nu trimitem invitații partenerului.</p>
      <button className="nb-button">Descarcă pentru calendar</button>
      {notice && <small role="status">{notice}</small>}
    </form>
  </details>
}

function Thread({ item, asOf, close }: { item: OfferSummary; asOf: number; close: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  const [mail, setMail] = useState(false)
  useEffect(() => { heading.current?.focus() }, [])
  return <>
    <button className="nb-thread-back" type="button" onClick={close}><ArrowLeft size={18} aria-hidden />Toate ofertele</button>
    <header>
      <h3 ref={heading} tabIndex={-1}>{item.partnerName}</h3>
      <p>{item.title}</p>
    </header>
    <ol className="nb-thread-history" aria-label="Istoric">
      <li>Ofertă creată <When date={item.createdAt} /></li>
      <li>{offerStatus[item.status]} {item.repliedAt ? <When date={item.repliedAt} /> : item.expiresAt &&
        <span>{item.status === 'pending' && 'Expiră pe '}<When date={item.expiresAt} /></span>}</li>
    </ol>
    {item.status === 'interested' && <p className="nb-small">Partenerul și-a exprimat interesul. Nu există un contract semnat.</p>}
    {reviewFollowUp(item, asOf) && <p className="nb-review-cue">Au trecut cel puțin 48 de ore de la creare. Verifică dacă ai trimis invitația și dacă ai primit un răspuns pe e-mail înainte să revii.</p>}
    <PrivateOffer item={item} />
    {item.status !== 'declined' && <>
      <details className="nb-thread-fold" onToggle={event => { if (event.currentTarget.open) setMail(true) }}>
        <summary><Mail size={19} aria-hidden />Scrie partenerului<ChevronRight size={18} aria-hidden /></summary>
        {mail && <div className="nib-offer nb-thread-card">
          <GmailOutreach subject={'Colaborare: ' + item.title}
            invitation={'Bună, echipa ' + item.partnerName + '!\n\nPutem discuta despre o colaborare pentru „' + item.title + '”? Ce interval vi s-ar potrivi?\n\nMulțumesc!'} />
        </div>}
      </details>
      <Reminder item={item} />
    </>}
  </>
}

export function ConnectInbox({ visible = true }: { visible?: boolean }) {
  const [offers, setOffers] = useState<OfferSummary[]>([])
  const [asOf, setAsOf] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  const [selected, setSelected] = useState('')
  const [filter, setFilter] = useState('')
  const [query, setQuery] = useState('')
  const controls = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let current: AbortController | undefined
    async function refresh() {
      current?.abort()
      setLoading(true)
      if (!visible || document.visibilityState === 'hidden') return
      const request = new AbortController()
      current = request
      try {
        const response = await fetch('/api/v1/partners/offers/inbox', {
          cache: 'no-store', credentials: 'same-origin', referrerPolicy: 'no-referrer',
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]),
        })
        if (!response.ok) throw new Error()
        const entries = latestNegotiations(summaries(await response.json()))
        if (!request.signal.aborted) {
          setOffers(entries)
          setAsOf(Date.now())
          setSelected(id => entries.some(item => item.id === id) ? id : '')
          setFailed(false)
        }
      } catch {
        if (!request.signal.aborted) {
          setOffers([])
          setSelected('')
          setFailed(true)
        }
      } finally { if (!request.signal.aborted) setLoading(false) }
    }
    void refresh()
    if (visible) document.addEventListener('visibilitychange', refresh)
    return () => {
      current?.abort()
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [revision, visible])
  const active = offers.find(item => item.id === selected)
  const term = query.trim().toLocaleLowerCase('ro')
  const matching = offers.filter(item => (item.partnerName + ' ' + item.title).toLocaleLowerCase('ro').includes(term))
  const filtered = matching.filter(item => !filter || item.status === filter)
  return <>
    {loading && <p role="status">Verificăm ofertele…</p>}
    {/* Hide during revalidation; keep a draft intact when returning from Google OAuth. */}
    <div className="nb-connect nb-thread-stack" hidden={loading || !visible}>
      {failed ? <p role="alert">Ofertele nu sunt disponibile. Verifică sesiunea sau încearcă din nou.</p>
        : !offers.length ? <p>Nu ai creat încă nicio ofertă. Alege un partener în Descoperă și deschide analiza colaborării.</p>
          : active ? <Thread key={active.id} item={active} asOf={asOf} close={() => {
            setSelected('')
            requestAnimationFrame(() => controls.current?.focus())
          }} /> : <>
            <ConnectDashboard items={matching} selected={filter} onFilter={setFilter} />
            <div className="nb-thread-filters">
              <input ref={controls} className="nb-input" type="search" aria-label="Caută în oferte" placeholder="Partener sau proiect"
                autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
              <select className="nb-input" aria-label="Stare ofertă" value={filter} onChange={event => setFilter(event.target.value)}>
                <option value="">Toate stările</option>
                {Object.entries(offerStatus).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
              </select>
            </div>
            <p className="nb-small" role="status">{!filtered.length ? 'Nicio ofertă nu corespunde filtrelor.' : 'Cele mai recente oferte · ' + filtered.length + ' din ' + offers.length}</p>
            <ul className="nb-inbox">
              {filtered.map(item => <li key={item.id}>
                <button type="button" onClick={() => setSelected(item.id)}>
                  <strong>{item.partnerName}<ChevronRight size={19} aria-hidden /></strong>
                  <span>{item.title}</span>
                  {reviewFollowUp(item, asOf) && <span className="nb-review-cue">Fără răspuns aici · 48 h+</span>}
                  <small><When date={item.createdAt} /><b data-state={item.status}>{offerStatus[item.status]}</b></small>
                </button>
              </li>)}
            </ul>
          </>}
    </div>
    <button className="nb-button" type="button" disabled={loading} onClick={() => setRevision(n => n + 1)}>
      <RefreshCw size={17} aria-hidden />Actualizează ofertele
    </button>
  </>
}
