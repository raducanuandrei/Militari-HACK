import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, MessageCircle, Send, RefreshCw } from 'lucide-react'
import { useLocale } from '../i18n/locale'
import { Context, listingFor, useListing, type Identity, type Directory, type Thread, type Booking, type Listing, type Candidate } from './internalDirectory'
import { parseEuroCents } from './economics'
import './internalConnect.css'

async function request<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/v1/partners/connect/' + path, {
    credentials: 'same-origin', cache: 'no-store', referrerPolicy: 'same-origin', signal,
    ...(body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

export function ConnectDirectory({ enabled, children }: { enabled: boolean; children: ReactNode }) {
  const [data, setData] = useState<Directory | null>()
  const [tick, setTick] = useState(0)
  const [revision, setRevision] = useState(0)
  const refresh = () => setRevision(n => n + 1)
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    request<Directory>('directory', undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result)
    }).catch(() => { if (!controller.signal.aborted) setData(null) })
    window.addEventListener('focus', refresh)
    return () => { controller.abort(); window.removeEventListener('focus', refresh) }
  }, [enabled, revision])
  return <Context.Provider value={{ data: enabled ? data : null, refresh, tick, onSend: () => setTick(n => n + 1) }}>
    {children}
  </Context.Provider>
}

function DateLabel({ value }: { value: string }) {
  const { t } = useLocale()
  return <time dateTime={value}>{new Date(value + 'T00:00:00Z').toLocaleDateString(t('ro-RO', 'en-GB'),
    { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}</time>
}

export function ListingTerms({ item, eventDate, compact, apply }: {
  item: Listing; eventDate?: string; compact?: boolean; apply?: (euros: string) => void
}) {
  const { t } = useLocale()
  const { feeCents, details, dates } = item.booking
  const status = eventDate && dates[eventDate]
  const fee = feeCents == null ? t('Tarif la cerere', 'Quote on request')
    : (feeCents / 100).toLocaleString(t('ro-RO', 'en-GB'), { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 })
  if (compact) return <div className="nb-artist-terms"><span>{fee}</span>
    <span>{status === 'busy' ? t('Data e ocupată', 'Date unavailable') : status === 'available' ? t('Data e liberă', 'Date available') : 'SYNQ · Connect'}</span>
  </div>
  return <div className="synq-direct synq-terms">
    <strong>{item.name} · {fee}</strong>
    {eventDate && <span><DateLabel value={eventDate} /> · {status === 'busy' ? t('Ocupat', 'Unavailable')
      : status === 'available' ? t('Disponibil', 'Available') : t('Întreabă despre dată', 'Ask about this date')}</span>}
    {details && <p>{details}</p>}
    {!!Object.keys(dates).length && <details>
      <summary>{t('Calendarul publicat', 'Shared dates')}</summary>
      {Object.keys(dates).sort().map(day => <p key={day}><DateLabel value={day} /> · {dates[day] === 'available' ? t('Disponibil', 'Available') : t('Ocupat', 'Unavailable')}</p>)}
    </details>}
    <small>{t('Actualizat de partener la ', 'Updated by partner on ')}<DateLabel value={item.updatedAt.slice(0, 10)} />. {t('Nu este o rezervare.', 'Not a confirmed booking.')}</small>
    {apply && feeCents !== null && status !== 'busy' && <button className="nb-button" type="button" onClick={() => apply((feeCents / 100).toFixed(2))}>
      {t('Folosește tariful în ofertă', 'Use fee in proposal')}</button>}
  </div>
}

export function InternalBookingInfo({ partner, eventDate, apply }: { partner: Candidate; eventDate?: string; apply?: (euros: string) => void }) {
  const item = useListing(partner)
  return item ? <ListingTerms item={item} eventDate={eventDate} apply={apply} /> : null
}

function SendButton({ viewer, partnerId, revision, message, threadId, onSent }: {
  viewer: string; partnerId: string; revision: string; message: string; threadId?: string; onSent?: () => void
}) {
  const { t } = useLocale()
  const { refresh, onSend } = useContext(Context)
  const [pending, setPending] = useState(false)
  const [sent, setSent] = useState('')
  const [error, setError] = useState(false)
  const active = useRef(false)
  const retry = useRef<{ text: string; id: string } | null>(null)
  const text = message.trim()
  const invalid = !text || text.length > 2000
  async function send() {
    if (active.current || invalid || sent === text) return
    active.current = true
    setPending(true)
    setError(false)
    try {
      if (retry.current?.text !== text) retry.current = { text, id: crypto.randomUUID() }
      const result = await request<{ threadId: string }>('messages', { viewer, partnerId, revision, threadId, requestId: retry.current.id, message: text })
      if (!result.threadId) throw new Error('Unconfirmed')
      setSent(text)
      onSent?.()
      onSend()
    } catch { setError(true); refresh() }
    finally { setPending(false); active.current = false }
  }
  return <>
    <button type="button" className="nb-button nb-primary" disabled={invalid || pending || text === sent} onClick={send}>
      <Send size={16} aria-hidden />{pending ? t('Se trimite…', 'Sending…') : threadId ? t('Trimite răspunsul', 'Send reply') : t('Trimite în SYNQ', 'Send in SYNQ')}
    </button>
    {text.length > 2000 && <small role="alert">{t('Maximum 2.000 de caractere.', 'Maximum 2,000 characters.')}</small>}
    {error && <small role="alert">{t('Trimiterea nu a fost confirmată. Verifică mesajele și profilul înainte de a reîncerca.', 'Delivery unconfirmed. Check messages and the profile before retrying.')}</small>}
    {sent && sent === text && <small role="status">{t('Trimis în Connect.', 'Sent in Connect.')}</small>}
  </>
}

export function InternalContact({ partner, message, eventDate }: { partner: Candidate; message: string; eventDate?: string }) {
  const { t } = useLocale()
  const { data } = useContext(Context)
  const item = listingFor(data, partner)
  if (data === undefined) return <p role="status">{t('Verificăm profilul…', 'Checking profile…')}</p>
  if (!item || !data) return <p className="nb-small">{t('Mesajele interne nu sunt disponibile pentru acest profil. Alege e-mailul.', 'Internal messaging is unavailable for this profile. Choose email.')}</p>
  if (data.own.some(me => me.partnerId === item.partnerId)) return <p>{t('Acesta este contul tău.', 'This is your account.')}</p>
  return <div className="synq-direct">
    <ListingTerms item={item} eventDate={eventDate} />
    <small>{t('Doar textul mesajului ajunge în contul SYNQ al partenerului. Nu trimitem e-mail.', 'Only the message text goes to this SYNQ account. No email will be sent.')}</small>
    <SendButton key={data.viewer + item.revision} viewer={data.viewer} partnerId={item.partnerId} revision={item.revision} message={message} />
  </div>
}

function EditListing({ owner, published, viewer }: { owner: Identity; published?: Listing; viewer: string }) {
  const { t } = useLocale()
  const { refresh } = useContext(Context)
  const booking = published?.booking
  const [price, setPrice] = useState(booking?.feeCents == null ? '' : (booking.feeCents / 100).toFixed(2))
  const [details, setDetails] = useState(booking?.details ?? '')
  const [day, setDay] = useState('')
  const [dates, setDates] = useState<Booking['dates']>(booking?.dates ?? {})
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(false)
  const feeCents = parseEuroCents(price)
  const invalid = !!price.trim() && feeCents === null
  async function publish(next: Booking | null) {
    if (pending) return
    setError(false)
    setPending(true)
    try {
      await request('profile', { viewer, partnerId: owner.partnerId, revision: published?.revision ?? null, booking: next })
      refresh()
    } catch { setError(true) }
    finally { setPending(false) }
  }
  return <section className="nb-destination-panel synq-direct">
    <div className="nb-destination-title"><CalendarDays size={20} aria-hidden /><h2>{owner.name} · {t('Rezervări', 'Bookings')}</h2></div>
    <p>{published ? t('Profil publicat. Poți primi mesaje în Connect.', 'Published. Your Connect inbox is open.') : t('Profil verificat. Mesajele sunt oprite.', 'Verified profile. Messaging is off.')}</p>
    <details><summary>{t('Tarif și disponibilitate', 'Fee and availability')}</summary>
      <div className="synq-direct">
        <label>{t('Onorariu de bază (€), opțional', 'Base fee (€), optional')}
          <input className="nb-input" value={price} inputMode="decimal" onChange={event => setPrice(event.target.value)} aria-invalid={invalid} /></label>
        {invalid && <small>{t('Scrie o sumă în euro cu cel mult două zecimale.', 'Enter a euro amount with up to two decimals.')}</small>}
        <label>{t('Detalii pentru parteneri', 'Details for partners')}<textarea className="nb-input" maxLength={600} value={details} onChange={event => setDetails(event.target.value)} /></label>
        <label>{t('Data', 'Date')}<input className="nb-input" type="date" value={day} onChange={event => setDay(event.target.value)} /></label>
        <div className="synq-date-actions">
          {(['available', 'busy'] as const).map(value => <button key={value} type="button" className="nb-button" disabled={!day || (!dates[day] && Object.keys(dates).length >= 60)}
            onClick={() => { setDates({ ...dates, [day]: value }); setDay('') }}>{value === 'available' ? t('Disponibil', 'Available') : t('Ocupat', 'Busy')}</button>)}
        </div>
        {Object.keys(dates).sort().map(value => <div key={value} className="synq-date-actions">
          <span><DateLabel value={value} /> · {dates[value] === 'available' ? t('Disponibil', 'Available') : t('Ocupat', 'Busy')}</span>
          <button type="button" className="nb-button" onClick={() => { const next = { ...dates }; delete next[value]; setDates(next) }}>{t('Elimină', 'Remove')}</button>
        </div>)}
        <small>{t('Publicarea afișează aceste date membrilor SYNQ și activează mesajele interne. Nu include date private.', 'Publishing shares these details with SYNQ members and enables internal messages. Do not include private details.')}</small>
        <button type="button" className="nb-button nb-primary" disabled={pending || invalid || !!day} onClick={() => publish({ feeCents, details, dates })}>
          {published ? t('Actualizează profilul', 'Update listing') : t('Publică și activează mesajele', 'Publish and enable messages')}</button>
        {published && <button type="button" className="nb-button" disabled={pending} onClick={() => publish(null)}>{t('Retrage profilul și oprește mesajele', 'Unpublish and stop messages')}</button>}
        {error && <small role="alert">{t('Nu s-a salvat. Reîncarcă profilul și verifică datele.', 'Not saved. Refresh the profile and check the details.')}</small>}
      </div>
    </details>
  </section>
}

export function ArtistBookingEditor() {
  const { data } = useContext(Context)
  return data?.own.map(owner => {
    const published = data.published.find(item => item.partnerId === owner.partnerId)
    return <EditListing key={data.viewer + owner.partnerId + (published?.revision ?? '')} owner={owner} published={published} viewer={data.viewer} />
  }) ?? null
}

function Conversation({ thread, viewer }: { thread: Thread; viewer: string }) {
  const { t } = useLocale()
  const [reply, setReply] = useState('')
  const label = thread.received ? t('Cerere pentru ', 'Inquiry for ') + thread.name + ' · ' + thread.threadId.slice(0, 6) : thread.name
  return <details>
    <summary>{label}</summary>
    <div className="synq-direct">
      {thread.messages.map((m, i) => <div className="synq-message" key={i} data-mine={m.mine}>
        <small>{m.mine ? t('Tu', 'You') : thread.received ? t('Solicitant', 'Requester') : thread.name} · {new Date(m.sentAt).toLocaleString(t('ro-RO', 'en-GB'))}</small>
        <p>{m.text}</p>
      </div>)}
      {thread.revision ? <>
        <label>{t('Răspuns', 'Reply')}<textarea className="nb-input" value={reply} maxLength={2000} onChange={event => setReply(event.target.value)} /></label>
        <SendButton viewer={viewer} partnerId={thread.partnerId} revision={thread.revision} threadId={thread.threadId} message={reply} onSent={() => setReply(current => current === reply ? '' : current)} />
      </> : <small>{t('Partenerul nu mai primește mesaje.', 'This partner is no longer accepting messages.')}</small>}
    </div>
  </details>
}

export function InternalInbox() {
  const { t } = useLocale()
  const { data, tick } = useContext(Context)
  const viewer = data?.viewer
  const [revision, setRevision] = useState(0)
  const [inbox, setInbox] = useState<{ viewer: string; threads: Thread[] }>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!viewer) return
    const controller = new AbortController()
    request<{ viewer: string; threads: Thread[] }>('inbox', undefined, controller.signal)
      .then(result => {
        if (controller.signal.aborted) return
        if (result.viewer !== viewer) throw new Error('Session changed')
        setFailed(false)
        setInbox(result)
      }).catch(() => { if (!controller.signal.aborted) { setFailed(true); setInbox(undefined) } })
    return () => controller.abort()
  }, [viewer, revision, tick])
  if (!viewer) return null
  const threads = inbox?.viewer === viewer ? inbox.threads : undefined
  return <section className="nb-destination-panel synq-direct" aria-label={t('Mesaje interne', 'Internal messages')}>
    <div className="nb-destination-title"><MessageCircle aria-hidden size={21} /><h2>{t('Mesaje interne', 'Internal messages')}</h2></div>
    {failed ? <p role="alert">{t('Nu am putut încărca mesajele.', 'Messages unavailable.')}</p>
      : threads?.length === 0 ? <small>{t('Nicio conversație încă.', 'No conversations yet.')}</small>
      : threads?.map(thread => <Conversation key={thread.threadId} thread={thread} viewer={viewer} />)}
    <button className="nb-button" type="button" onClick={() => setRevision(n => n + 1)}><RefreshCw size={17} aria-hidden />{t('Actualizează mesajele', 'Refresh messages')}</button>
  </section>
}
