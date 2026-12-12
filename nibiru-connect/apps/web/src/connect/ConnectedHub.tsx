import { messageStarter, type Preferences } from '../personalization/model'
import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react'
import { ArrowLeft, FileText, Info, MessageCircle, RefreshCw, Search, Send } from 'lucide-react'
import { ConnectedDeal } from './ConnectedDeal'
import {
  acceptedSnapshot, connectRequest, ConnectedRequestError, getDeal, getInbox, normalizeSearch,
  type ConnectedInbox, type ConnectedLanguage, type ConnectedThread, type DealState,
} from './memberDeals'
import './connect.css'
import './connectedHub.css'

function threadLabel(thread: ConnectedThread, language: ConnectedLanguage) {
  return (thread.member && thread.received
    ? thread.counterpartName
    : thread.name) || (language === 'ro' ? 'Cont SYNQ' : 'SYNQ account')
}

function useAuthenticatedInbox() {
  const [state, setState] = useState<ConnectedInbox>()
  const [error, setError] = useState(false)
  const [settled, setSettled] = useState(-1)
  const [generation, refresh] = useState(0)
  const busy = generation !== settled
  useEffect(() => {
    const controller = new AbortController()
    void getInbox(AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])).then(next => {
      if (controller.signal.aborted) return
      setState(next)
      setError(false)
    }).catch(() => {
      if (controller.signal.aborted) return
      setState(undefined)
      setError(true)
    }).finally(() => { if (!controller.signal.aborted) setSettled(generation) })
    return () => controller.abort()
  }, [generation])
  useEffect(() => {
    function reload() { if (document.visibilityState === 'visible') refresh(n => n + 1) }
    const timer = window.setInterval(reload, 16000)
    window.addEventListener('focus', reload)
    return () => { window.removeEventListener('focus', reload); window.clearInterval(timer) }
  }, [])
  return { state, error, busy, generation, refresh: () => refresh(n => n + 1) }
}

export function ConnectedHub({ language, activeThreadId, goToDossiers, preferences }: {
  language: ConnectedLanguage; activeThreadId?: string; goToDossiers?: () => void; preferences?: Preferences | null
}) {
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  const inbox = useAuthenticatedInbox()
  const [choice, setChoice] = useState<{ requested?: string; thread: string | null }>()
  const [query, setQuery] = useState('')
  const [direction, setDirection] = useState('')
  const [drawer, setDrawer] = useState<{ requested?: string; thread: string }>()
  const lookup = useRef<HTMLInputElement>(null)
  const details = useRef<HTMLButtonElement>(null)
  const rightPane = useRef<HTMLElement>(null)
  const threads = inbox.state?.threads ?? []
  const explicit = choice?.requested === activeThreadId ? choice?.thread : activeThreadId
  const filtered = threads.filter(thread =>
    (!direction || (thread.received ? 'in' : 'out') === direction)
      && normalizeSearch([threadLabel(thread, language), ...thread.messages.map(m => m.text)].join(' ')).includes(normalizeSearch(query)))
  const active = explicit === null ? filtered[0] : threads.find(e => e.threadId === explicit) ?? filtered[0]
  const opened = explicit != null && active?.threadId === explicit
  const drawerOpen = drawer?.requested === activeThreadId && drawer?.thread === active?.threadId && Boolean(active)
  const choose = (thread: string | null) => {
    setChoice({ requested: activeThreadId, thread })
    setDrawer(undefined)
  }
  function showDetails() {
    if (!active) return
    setDrawer({ requested: activeThreadId, thread: active.threadId })
    requestAnimationFrame(() => rightPane.current?.focus())
  }
  function hideDetails() {
    setDrawer(undefined)
    requestAnimationFrame(() => details.current?.focus())
  }

  return <section className={'connect synq-connected ' + (drawerOpen ? 'showInfo' : opened ? 'showChat' : 'showList')}
    aria-label={t('Connect · Mesaje private', 'Connect · Private chats')} onKeyDown={e => {
      if (e.key === 'Escape' && drawerOpen) { e.stopPropagation(); hideDetails() }
    }}>
    <aside className="inbox" aria-label={t('Conversații', 'Conversations')}>
      <div className="connectFilters">
        <p className="synq-c-kicker">SYNQ / CONNECT</p>
        <h2>{t('Conversații', 'Conversations')}</h2>
        <label><Search size={16} aria-hidden /><input ref={lookup} type="search" autoComplete="off"
          value={query} onChange={event => setQuery(event.target.value)} placeholder={t('Nume sau mesaj', 'Name or message')}
          aria-label={t('Caută în mesaje', 'Search messages')} /></label>
        <select value={direction} onChange={event => setDirection(event.target.value)} aria-label={t('Tipul conversației', 'Chat type')}>
          <option value="">{t('Toate conversațiile', 'All chats')} ({threads.length})</option>
          <option value="in">{t('Cereri primite', 'Incoming inquiries')}</option>
          <option value="out">{t('Cereri trimise', 'Outgoing inquiries')}</option>
        </select>
        <button type="button" disabled={inbox.busy} className="synq-c-refresh" onClick={inbox.refresh}>
          <RefreshCw size={14} aria-hidden />{t('Actualizează mesajele', 'Refresh messages')}
        </button>
      </div>
      {inbox.error && <p role="alert">{t('Conversațiile nu pot fi încărcate. Verifică sesiunea și încearcă din nou.',
        'Could not load your chats. Check your session and try again.')}</p>}
      {!inbox.state && inbox.busy && <p role="status">{t('Încărcăm conversațiile…', 'Loading chats…')}</p>}
      {inbox.state && !threads.length && <p>{t('Alege un profil listat din Descoperă și trimite un mesaj.',
        'Choose a listed profile in Discover and send a message.')}</p>}
      {!!threads.length && !filtered.length && <p>{t('Nicio conversație cu aceste filtre.', 'No chats match these filters.')}</p>}
      {filtered.map(thread => {
        const last = thread.messages.at(-1)
        const name = threadLabel(thread, language)
        return <button type="button" className="thread" key={thread.threadId} aria-current={thread === active ? 'true' : undefined}
          onClick={() => choose(thread.threadId)}>
          <span className="synq-c-avatar" aria-hidden>{name.slice(0, 2).toLocaleUpperCase()}</span>
          <span><b>{name}</b>
            <small>{thread.received ? t('Solicitare primită', 'Incoming inquiry') : t('Solicitare trimisă', 'Outgoing inquiry')}</small>
            {last && <span>{last.mine && t('Tu: ', 'You: ')}{last.text}</span>}
          </span>
        </button>
      })}
    </aside>
    {active && inbox.state ? <ThreadWorkspace
      key={inbox.state.viewer + ':' + active.threadId}
      language={language} preferences={preferences} viewer={inbox.state.viewer} thread={active} refresh={inbox.refresh} generation={inbox.generation}
      details={details} rightPane={rightPane} showDetails={showDetails} hideDetails={hideDetails} goToDossiers={goToDossiers}
      back={() => { choose(null); requestAnimationFrame(() => lookup.current?.focus()) }} />
      : <section className="chat synq-c-empty"><MessageCircle size={25} aria-hidden /><h3>{t('Alege o conversație', 'Choose a conversation')}</h3>
        <p>{t('Mesajele și ofertele de aici rămân între participanți.', 'Messages and offers here stay between the participants.')}</p></section>}
  </section>
}

function ThreadWorkspace({ language, viewer, thread, refresh, generation, details, rightPane, back, showDetails, hideDetails, goToDossiers, preferences }: {
  language: ConnectedLanguage
  viewer: string
  thread: ConnectedThread
  preferences?: Preferences | null
  refresh: () => void
  generation: number
  details: RefObject<HTMLButtonElement | null>
  rightPane: RefObject<HTMLElement | null>
  back: () => void
  showDetails: () => void
  hideDetails: () => void
  goToDossiers?: () => void
}) {
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  const [message, setMessage] = useState('')
  const starter = messageStarter(language, preferences ?? null, thread.counterpartRole)
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState(false)
  const [deal, setDeal] = useState<DealState>()
  const [dealError, setDealError] = useState(false)
  const retryMessage = useRef<{ text: string; id: string } | null>(null)
  const requestInFlight = useRef(false)
  const transcript = useRef<HTMLDivElement>(null)
  const updates = useRef(0)

  useEffect(() => {
    if (!thread.member) return
    const controller = new AbortController()
    const started = updates.current
    void getDeal(viewer, thread.threadId, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)])).then(next => {
      if (!controller.signal.aborted && updates.current === started) {
        setDeal(next)
        setDealError(false)
      }
    }).catch(error => {
      if (controller.signal.aborted || updates.current !== started) return
      if (error instanceof ConnectedRequestError && [401, 403, 404].includes(error.status)) setDeal(undefined)
      setDealError(true)
    })
    return () => controller.abort()
  }, [viewer, thread.threadId, thread.member, generation])

  const name = threadLabel(thread, language)
  const latest = deal?.versions.at(-1)
  const accepted = deal && acceptedSnapshot(deal)
  const timeline = [
    ...thread.messages.map((m, i) => ({ kind: 'message' as const, key: 'm:' + i, at: m.sentAt, m })),
    ...(deal?.versions ?? []).map(v => ({ kind: 'offer' as const, key: 'v:' + v.version, at: v.sentAt, v })),
  ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.at.localeCompare(b.at))
  const eventCount = timeline.length
  useEffect(() => {
    if (transcript.current) transcript.current.scrollTop = transcript.current.scrollHeight
  }, [eventCount])

  async function send(event: FormEvent) {
    event.preventDefault()
    const text = message.trim()
    if (!text || text.length > 2000 || !thread.revision || requestInFlight.current) return
    requestInFlight.current = true
    setSending(true)
    setSendError(false)
    setSent(false)
    if (retryMessage.current?.text !== text) retryMessage.current = { text, id: crypto.randomUUID() }
    try {
      const result = await connectRequest<{ threadId: string }>('messages', {
        viewer, partnerId: thread.partnerId, revision: thread.revision,
        threadId: thread.threadId, requestId: retryMessage.current.id, message: text,
      })
      if (result.threadId !== thread.threadId) throw new Error('Unconfirmed reply')
      setMessage(current => current === message ? '' : current)
      setSent(true)
      retryMessage.current = null
      refresh()
    } catch { setSendError(true) }
    finally { requestInFlight.current = false; setSending(false) }
  }

  return <>
    <section className="chat" aria-label={name}>
      <header>
        <button type="button" className="synq-c-list-back" onClick={back} aria-label={t('Toate conversațiile', 'All chats')}><ArrowLeft size={17} aria-hidden /></button>
        <span className="synq-c-avatar" aria-hidden>{name.slice(0, 2).toLocaleUpperCase()}</span>
        <div><strong>{name}</strong><small>{t('Conversație privată între conturi SYNQ', 'Private chat between SYNQ accounts')}</small></div>
        <button type="button" ref={details} className="synq-c-details" aria-controls="synq-connected-deal" onClick={showDetails}>
          <Info size={16} aria-hidden />{t('Termeni', 'Terms')}
        </button>
      </header>
      <div className="transcript" ref={transcript} role="log" tabIndex={0} aria-label={t('Istoricul conversației', 'Chat history')}>
        {timeline.map(event => {
          const mine = event.kind === 'message' ? event.m.mine : event.v.mine
          return <article className={mine ? 'out' : ''} key={event.key}>
            <small>{mine ? t('Tu', 'You') : name} · <time dateTime={event.at}>
              {new Date(event.at).toLocaleString(t('ro-RO', 'en-GB'), { dateStyle: 'short', timeStyle: 'short' })}</time></small>
            {event.kind === 'message' ? <div className="bubble">{event.m.text}</div> : <div className="bubble synq-c-event">
              <strong><FileText size={15} aria-hidden />{event.v.version === 1 ? t('Ofertă', 'Offer') : t('Contraofertă', 'Counteroffer')} v{event.v.version}</strong>
              <span>{event.v.terms.service}</span>
              {event.v.version === latest?.version && <small>{t('Versiunea actuală', 'Current version')}</small>}
              {event.v.version === accepted?.version && <small>{t('Termeni agreați', 'Terms agreed')}</small>}
            </div>}
          </article>
        })}
      </div>
      <form className="composer" onSubmit={send}>
        {thread.revision ? <div className="write">
          <textarea value={message} onChange={event => { setMessage(event.target.value); setSent(false) }} rows={2} maxLength={2000}
            aria-label={t('Răspuns', 'Reply')} placeholder={t('Scrie un mesaj…', 'Write a message…')} />
          <button type="submit" className="primary" disabled={!message.trim() || sending}><Send size={16} aria-hidden />
            {t('Trimite răspunsul', 'Send reply')}</button>
        </div> : <p>{t('Profilul nu mai primește mesaje. Poți citi conversația existentă.', 'This profile is no longer receiving messages. You can read the existing chat.')}</p>}
        {thread.revision && starter && <button type="button" className="synq-c-refresh" disabled={sending || Boolean(message.trim())}
          onClick={() => { setMessage(starter); setSent(false) }}>
          {t('Folosește un mesaj de pornire', 'Use a message starter')}
        </button>}
        {sent && <small role="status">{t('Mesaj trimis în SYNQ.', 'Message sent in SYNQ.')}</small>}
        {sendError && <p role="alert" className="synq-c-error">{t('Mesajul nu a fost confirmat. Actualizează conversația și încearcă din nou.', 'Message not confirmed. Refresh the chat and try again.')}</p>}
      </form>
    </section>
    <aside id="synq-connected-deal" ref={rightPane} tabIndex={-1} className="deal"
      aria-label={t('Termeni colaborare', 'Deal terms')}>
      <button className="synq-c-details" type="button" onClick={hideDetails}><ArrowLeft size={16} aria-hidden />
        {t('Înapoi la conversație', 'Back to chat')}</button>
      <p className="synq-c-kicker">{t('COLABORARE', 'PARTNERSHIP')}</p>
      <h2>{name}</h2>
      <small>{t('Vizibil doar participanților.', 'Visible only to participants.')}</small>
      {thread.member ? <>
        {!deal && !dealError && <p role="status">{t('Încărcăm termenii…', 'Loading terms…')}</p>}
        {dealError && <p role="alert">{t('Termenii nu s-au încărcat. Actualizează mesajele.', 'Terms could not be loaded. Refresh messages.')}</p>}
        {deal && !dealError && <ConnectedDeal viewer={viewer} thread={thread} language={language} deal={deal} refresh={refresh}
          goToDossiers={goToDossiers} updateDeal={next => { updates.current += 1; setDeal(next) }} />}
      </> : <p>{t('Negocierea internă este disponibilă pentru profilurile publicate în SYNQ.', 'Internal negotiation is available for profiles listed on SYNQ.')}</p>}
    </aside>
  </>
}
