import { useLocale } from '../i18n/locale'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'
import './offer.css'

type Connection = { available: boolean; connected: boolean; email: string | null }
type Text = { recipient: string; subject: string; body: string }
type Review = Text & { from?: string; confirmationId?: string }
type SendResult = { status: 'sent' | 'unknown' | 'rejected' | 'limited' | 'unavailable'; alreadySent?: boolean }

const notices = {
  choose: ['Alege contul în fereastra Google și revino aici.', 'Choose an account in the Google window, then return here.'],
  failed: ['Conectarea Gmail nu a putut porni. Poți folosi aplicația de e-mail.', 'Could not connect Gmail. You can still use your email app.'],
  disconnected: ['Ai deconectat Gmail de la sesiunea curentă din SYNQ.', 'You disconnected Gmail from this SYNQ session.'],
  retry: ['Nu am putut deconecta Gmail. Încearcă din nou.', 'Could not disconnect Gmail. Try again.'],
  fallback: ['Gmail nu a pregătit previzualizarea. Poți deschide copia de mai jos în aplicația de e-mail.', 'Gmail could not prepare a preview. You can open the copy below in your email app.'],
  duplicate: ['Același mesaj a fost deja trimis. Nu l-am mai trimis.', 'This email was already sent. We did not send it again.'],
  sent: ['Mesaj trimis din Gmail.', 'Email sent via Gmail.'],
  rejected: ['Gmail a refuzat trimiterea. Verifică contul și pregătește o nouă previzualizare.', 'Gmail rejected this email. Check your account and prepare a new preview.'],
  limited: ['Ai atins limita de trimitere. Mesajul nu a fost trimis.', 'Sending limit reached. Your email was not sent.'],
  unavailable: ['Previzualizarea sau sesiunea nu mai este disponibilă. Mesajul nu a fost trimis; verifică din nou înainte să trimiți.', 'Preview or session unavailable. Your email was not sent. Review it again before sending.'],
  unknown: ['Nu am putut confirma trimiterea. Verifică în Gmail → Mesaje trimise înainte să încerci din nou.', 'We could not confirm delivery. Check Gmail → Sent before trying again.'],
  copied: ['Mesajul de invitație a fost copiat.', 'Invitation copied.'],
  manual: ['Selectează și copiază manual textul de mai sus.', 'Select and copy the text above manually.'],
} as const

const api = '/api/v1/partners/gmail'
const email = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*\.[A-Za-z]{2,63}$/

async function apiCall<T>(path: string, method: 'GET' | 'POST' = 'GET', body?: unknown, signal?: AbortSignal): Promise<{ ok: boolean; data: T }> {
  const request = await fetch(api + path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: 'no-store',
    referrerPolicy: method === 'POST' ? 'same-origin' : 'no-referrer',
    signal,
  })
  return { ok: request.ok, data: await request.json() as T }
}

function mailLink({ recipient, subject, body }: Text) {
  const query = 'subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body.replace(/\n/g, '\r\n'))
  // Validated single recipient. Encode local-part characters so they never become URI syntax.
  const [local, domain] = recipient.split('@')
  return 'mailto:' + (domain ? encodeURIComponent(local) + '@' + domain : '') + '?' + query
}

type OutreachProps = { subject: string; invitation: string; onMessageChange?: (value: string) => void }

export function GmailConnection() {
  const { t } = useLocale()
  return <section className="nb-destination-panel" aria-label={t('Conexiune e-mail', 'Email connection')}>
    <div className="nb-destination-title"><Mail aria-hidden="true" size={23} /><h2>Gmail</h2></div>
    <div className="nib-offer nb-mail-account">
      <Mailbox accountOnly subject="" invitation="" />
    </div>
  </section>
}

export function GmailOutreach(props: OutreachProps) {
  return <Mailbox {...props} accountOnly={false} />
}

function Mailbox({ subject, invitation, accountOnly, onMessageChange }: OutreachProps & { accountOnly: boolean }) {
  const { t } = useLocale()
  const [edits, setDraft] = useState<Partial<Text>>({})
  const draft: Text = {
    recipient: edits.recipient ?? '',
    subject: edits.subject ?? subject.slice(0, 180).replace(/[\r\n]/g, ' '),
    body: onMessageChange ? invitation : edits.body ?? invitation,
  }
  const [connection, setConnection] = useState<Connection>()
  const [review, setReview] = useState<Review>()
  const [confirmed, setConfirmed] = useState(false)
  const [pending, setPending] = useState(false)
  const [oauthLink, setOauthLink] = useState('')
  const [watchConnection, setWatchConnection] = useState(false)
  const [notice, setNotice] = useState<keyof typeof notices | ''>('')
  const [result, setResult] = useState<SendResult['status']>()
  const locked = useRef(false)
  const reviewTitle = useRef<HTMLHeadingElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  const latest = useRef(0)
  async function refresh(signal?: AbortSignal) {
    const generation = ++latest.current
    let next: Connection | undefined
    try {
      const current = await apiCall<Connection>('/status', 'GET', undefined, signal)
      if (current.ok && typeof current.data?.available === 'boolean') next = current.data
    } catch { /* Manual email remains usable on static and offline deployments. */ }
    if (!signal?.aborted && latest.current === generation) {
      setConnection(next)
      if (next?.connected) {
        setWatchConnection(false)
        setOauthLink('')
        setNotice(message => message === 'choose' ? '' : message)
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    const update = () => {
      if (!panel.current?.closest('[hidden]') && document.visibilityState !== 'hidden') void refresh(controller.signal)
    }
    update()
    const observer = new MutationObserver(update)
    // The pinned composer can mount in a previously visited, hidden Connect tab.
    for (const selector of ['.nb-stage > div', '.nb-connect', '.nb-outreach-editor > div']) {
      const observed = panel.current?.closest(selector)
      if (observed) observer.observe(observed, { attributes: true, attributeFilter: ['hidden'] })
    }
    window.addEventListener('focus', update)
    return () => { observer.disconnect(); controller.abort(); window.removeEventListener('focus', update) }
  }, [])

  useEffect(() => {
    if (!watchConnection || connection?.connected) return
    const controller = new AbortController()
    const poll = window.setInterval(() => {
      if (!panel.current?.closest('[hidden]') && document.visibilityState !== 'hidden') void refresh(controller.signal)
    }, 2300)
    const timeout = window.setTimeout(() => setWatchConnection(false), 90_000)
    return () => { controller.abort(); window.clearInterval(poll); window.clearTimeout(timeout) }
  }, [watchConnection, connection?.connected])

  useEffect(() => {
    if (review) reviewTitle.current?.focus()
  }, [review])

  async function connect() {
    if (locked.current) return
    const popup = window.open('about:blank', '_blank')
    if (popup) popup.opener = null
    locked.current = true
    setPending(true)
    setNotice('')
    setOauthLink('')
    try {
      const result = await apiCall<{ url?: string }>('/connect', 'POST')
      if (!result.ok || !result.data.url || new URL(result.data.url).origin !== 'https://accounts.google.com') throw new Error()
      setOauthLink(result.data.url)
      if (popup) popup.location.href = result.data.url
      setWatchConnection(true)
      setNotice('choose')
    } catch {
      popup?.close()
      setNotice('failed')
    } finally { locked.current = false; setPending(false) }
  }

  async function disconnect() {
    if (locked.current) return
    locked.current = true
    setPending(true)
    try {
      const result = await apiCall<Connection>('/disconnect', 'POST')
      if (!result.ok) throw new Error()
      ++latest.current
      setConnection(result.data)
      setOauthLink('')
      setWatchConnection(false)
      setReview(undefined)
      setConfirmed(false)
      setNotice('disconnected')
    } catch { setNotice('retry') }
    finally { locked.current = false; setPending(false) }
  }

  const addr = draft.recipient.trim()
  const valid = ((!addr && !connection?.connected) || (addr.length <= 254 && addr.split('@')[0].length <= 64 && email.test(addr) && !addr.includes('..') && !addr.startsWith('.') && !addr.includes('.@')))
    && draft.subject.trim() && draft.body.trim()
  const maySend = Boolean(connection?.connected && addr)

  // Editing the shared invitation from a report or SYNQ must invalidate an old review.
  const changed = Boolean(onMessageChange && review && !result && (
    review.body !== draft.body.replace(/\r\n?/g, '\n').trim() || review.subject !== draft.subject.trim()
  ))
  if (changed && !pending) {
    setReview(undefined)
    setConfirmed(false)
    setNotice('')
  }

  async function prepare(event: FormEvent) {
    event.preventDefault()
    if (locked.current || !valid || result === 'unknown') return
    const shaped = { recipient: addr, subject: draft.subject.trim(), body: draft.body.replace(/\r\n?/g, '\n').trim() }
    setConfirmed(false)
    setResult(undefined)
    setNotice('')
    if (!maySend) { setReview(shaped); return }
    locked.current = true
    setPending(true)
    try {
      const reply = await apiCall<Review>('/draft', 'POST', shaped)
      if (!reply.ok || !reply.data.confirmationId || !reply.data.from || reply.data.from !== connection?.email ||
          reply.data.recipient !== shaped.recipient || reply.data.subject !== shaped.subject || reply.data.body !== shaped.body) throw new Error()
      setReview(reply.data)
    } catch {
      setNotice('fallback')
      setReview(shaped)
      void refresh()
    } finally { locked.current = false; setPending(false) }
  }

  async function send() {
    if (!canSend || !confirmed || !review?.confirmationId || locked.current || result) return
    locked.current = true
    setPending(true)
    setNotice('')
    try {
      const reply = await apiCall<SendResult>('/send', 'POST', { confirmationId: review.confirmationId, confirmed: true })
      const state = reply.data.status
      if (reply.ok && state === 'sent') {
        setResult('sent')
        setNotice(reply.data.alreadySent ? 'duplicate' : 'sent')
      } else if (state === 'rejected') {
        setResult('rejected')
        setNotice('rejected')
      } else if (state === 'limited') {
        setResult('limited')
        setNotice('limited')
      } else if (state === 'unavailable') {
        setResult('unavailable')
        setNotice('unavailable')
      } else {
        setResult('unknown')
        setNotice('unknown')
      }
    } catch {
      setResult('unknown')
      setNotice('unknown')
    } finally { locked.current = false; setPending(false); setConfirmed(false) }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(review?.body ?? draft.body); setNotice('copied') }
    catch { setNotice('manual') }
  }

  function edit() {
    setReview(undefined)
    setConfirmed(false)
    setNotice('')
    setResult(undefined)
  }

  const canSend = Boolean(!changed && review?.confirmationId && connection?.connected && review.from === connection.email && result === undefined)
  return <>
    <div ref={panel} className="nib-offer-form">
      <p className="nib-offer-muted">
        {connection?.connected ? t('Gmail conectat în această sesiune: ', 'Gmail connected for this session: ') + connection.email + '.'
          : connection?.available ? t('Poți conecta temporar Gmail doar pentru trimitere. SYNQ nu citește căsuța de e-mail.', 'Connect Gmail temporarily to send email only. SYNQ does not read your inbox.')
            : accountOnly ? (connection ? t('Gmail nu este configurat. Poți deschide invitațiile în aplicația ta de e-mail.', 'Gmail is not set up. You can open invitations in your email app.') : t('Conexiunea Gmail nu este confirmată.', 'Gmail connection not confirmed.'))
              : t('Poți pregăti invitația și o poți trimite din aplicația ta de e-mail.', 'Prepare the invitation here and send it from your email app.')}
      </p>
      {connection?.available && !review && !result && <div className="nib-offer-row nib-offer-actions">
        {connection.connected
          ? <button type="button" className="nib-offer-secondary" disabled={pending} onClick={() => void disconnect()}>{t('Deconectează Gmail', 'Disconnect Gmail')}</button>
          : <button type="button" className="nib-offer-secondary" disabled={pending} onClick={() => void connect()}>{t('Conectează Gmail', 'Connect Gmail')}</button>}
        {watchConnection && !connection.connected && <>
          {oauthLink && <a className="nib-offer-secondary" href={oauthLink} target="_blank" rel="noopener noreferrer">{t('Continuă în Google', 'Continue with Google')}</a>}
          <button type="button" className="nib-offer-secondary" onClick={() => void refresh()}>{t('Verifică legătura', 'Check connection')}</button>
        </>}
      </div>}
      {accountOnly ? <small>{t('Trimiți din Connect doar după ce verifici mesajul. Răspunsurile prin e-mail rămân în Gmail.', 'Review your email before sending it from Connect. Replies stay in Gmail.')}</small> : !review ? <form className="nib-offer-form" onSubmit={event => void prepare(event)}>
        <label>{t('Destinatar', 'Recipient')}
          <input type="email" required={Boolean(connection?.connected)} placeholder={t('partener@exemplu.ro', 'partner@example.com')} inputMode="email" autoComplete="off" maxLength={254} value={draft.recipient}
            onChange={event => setDraft({ ...edits, recipient: event.target.value })} />
        </label>
        <label>{t('Subiect', 'Subject')} <input required maxLength={180} value={draft.subject} onChange={event => setDraft({ ...edits, subject: event.target.value })} /></label>
        <label>{t('Text pentru partener', 'Message for partner')}
          <textarea required maxLength={4000} rows={6} value={draft.body} onChange={event => onMessageChange ? onMessageChange(event.target.value) : setDraft({ ...edits, body: event.target.value })} />
        </label>
        <div className="nib-offer-row nib-offer-actions">
          <button className="nib-offer-secondary" disabled={pending || !valid}>{pending ? t('Se pregătește…', 'Preparing…') : t('Previzualizează e-mailul', 'Preview email')}</button>
          <button type="button" className="nib-offer-secondary" onClick={() => void copy()}>{t('Copiază invitația', 'Copy invitation')}</button>
        </div>
      </form> : <section className="nib-offer-form" aria-label={t('Previzualizare e-mail', 'Email preview')}>
        <h3 ref={reviewTitle} tabIndex={-1}>{t('Verifică înainte de trimitere', 'Review before sending')}</h3>
        <dl className="nib-offer-terms">
          {review.from && <div><dt>{t('De la', 'From')}</dt><dd>{review.from}</dd></div>}
          <div><dt>{t('Către', 'To')}</dt><dd>{review.recipient || t('Alegi în aplicația de e-mail', 'Choose in your email app')}</dd></div>
          <div><dt>{t('Subiect', 'Subject')}</dt><dd>{review.subject}</dd></div>
        </dl>
        <label>{t('Mesaj', 'Message')} <textarea rows={7} readOnly value={review.body} /></label>
        {canSend && <label className="nib-offer-row" style={{ justifyContent: 'start' }}>
          <input style={{ width: 'auto', minHeight: 0 }} type="checkbox" checked={confirmed} disabled={pending} onChange={event => setConfirmed(event.target.checked)} />
          {t('Confirm destinatarul și conținutul acestui mesaj.', 'I confirm the recipient and contents of this email.')}
        </label>}
        <div className="nib-offer-row nib-offer-actions">
          {result !== 'unknown' && result !== 'sent' && <button type="button" className="nib-offer-secondary" disabled={pending} onClick={edit}>{t('Editează e-mailul', 'Edit email')}</button>}
          {canSend && <button type="button" className="nib-offer-primary" disabled={pending || !confirmed} onClick={() => void send()}>{pending ? t('Se trimite…', 'Sending…') : t('Trimite prin Gmail', 'Send via Gmail')}</button>}
          {!pending && result !== 'unknown' && result !== 'sent' && <a className="nib-offer-secondary" href={mailLink(review)}>{t('Deschide în aplicația de e-mail', 'Open in email app')}</a>}
        </div>
      </section>}
      {notice && <small role="status">{t(notices[notice][0], notices[notice][1])}</small>}
    </div>
  </>
}
