import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, CalendarPlus, ChevronRight, KeyRound, Mail, RefreshCw } from 'lucide-react'
import { useLocale } from '../i18n/locale'
import { ConnectDashboard } from './ConnectDashboard'
import { latestNegotiations, reviewFollowUp } from './connectSummary'
import { GmailOutreach } from './GmailOutreach'
import { OwnerStatus } from './Offer'
import { offerStatus, ownerKey, reminder, summaries, type OfferSummary } from './connectTools'
import './connectInbox.css'

const englishStatus: typeof offerStatus = {
  pending: 'Awaiting reply',
  expired: 'Expired',
  interested: 'Interested',
  declined: 'Declined',
  counter: 'Counteroffer',
}

function When({ date }: { date: string }) {
  const { locale } = useLocale()
  return <time dateTime={date}>{new Date(date).toLocaleDateString(locale === 'ro' ? 'ro-RO' : 'en-GB')}</time>
}

function PrivateOffer({ item }: { item: OfferSummary }) {
  const { t } = useLocale()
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
  return <details className="nb-thread-fold" name="nb-connect-dialog">
    <summary><KeyRound size={19} aria-hidden />{t('Detalii private', 'Private details')}<ChevronRight size={18} aria-hidden /></summary>
    <form className="nb-thread-stack" onSubmit={unlock}>
      <label>{t('Linkul tău de administrare', 'Your management link')}
        <input type="password" className="nb-input" name="link" autoComplete="off" required placeholder="https://…/#manage=…" />
      </label>
      <button type="submit" className="nb-button">{t('Deschide răspunsul', 'View reply')}</button>
      {error && <p className="nb-alert" role="alert">{t('Lipește linkul privat complet, nu invitația partenerului.', 'Paste your full private link, not the partner invitation.')}</p>}
    </form>
    {token && <div className="nib-offer nb-thread-card">
      <OwnerStatus key={token} ownerToken={token} expectedId={item.id} />
    </div>}
  </details>
}

function Reminder({ item }: { item: OfferSummary }) {
  const { locale, t } = useLocale()
  const [notice, setNotice] = useState<'download' | 'error'>()
  function download(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const when = new Date(String(new FormData(event.currentTarget).get('when')))
    try {
      const file = new Blob([reminder(item, when, new Date(), locale)], { type: 'text/calendar;charset=utf-8' })
      const anchor = document.createElement('a')
      anchor.href = URL.createObjectURL(file)
      anchor.download = 'SYNQ-connect.ics'
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(anchor.href), 15000)
      setNotice('download')
    } catch { setNotice('error') }
  }
  return <details className="nb-thread-fold">
    <summary><CalendarPlus size={19} aria-hidden />{t('Amintește-mi să revin', 'Set a reminder')}<ChevronRight size={18} aria-hidden /></summary>
    <form className="nb-thread-stack" onSubmit={download}>
      <label>{t('Data și ora locală', 'Local date and time')}<input className="nb-input" type="datetime-local" required name="when" /></label>
      <p className="nb-small">{t('Doar pentru tine. Nu trimitem invitații partenerului.', 'Only for you. We won’t invite your partner.')}</p>
      <button className="nb-button">{t('Descarcă pentru calendar', 'Download for calendar')}</button>
      {notice && <small role="status">{notice === 'download'
        ? t('Deschide fișierul .ics pentru a adăuga evenimentul în calendarul tău.', 'Open the .ics file to add this reminder to your calendar.')
        : t('Alege o dată viitoare și încearcă din nou.', 'Choose a future date and try again.')}</small>}
    </form>
  </details>
}

// One keyed thread and one set of forms at every width. Only the owner-link
// submission in PrivateOffer may request terms; inbox rows carry no amounts.
export function ConnectThread({ item, asOf, close }: { item: OfferSummary; asOf: number; close: () => void }) {
  const { locale, t } = useLocale()
  const heading = useRef<HTMLHeadingElement>(null)
  const [mail, setMail] = useState(false)
  const nextStep = {
    pending: t('Vei vedea aici răspunsul primit prin link. Verifică separat e-mailul.', 'Replies via the invitation link appear here. Check email separately.'),
    counter: t('Deschide detaliile private pentru a compara condițiile și a pregăti o nouă versiune.', 'Open private details to compare terms and prepare a revised offer.'),
    interested: t('Partenerul și-a exprimat interesul. Nu există un contract semnat.', 'The partner is interested. This is not a signed contract.'),
    expired: t('Linkul de răspuns a expirat. Verifică dacă partenerul mai este interesat înainte de o nouă ofertă.', 'The reply link has expired. Check whether the partner is still interested before making a new offer.'),
    declined: t('Partenerul a refuzat oferta. Poți consulta răspunsul în detaliile private.', 'The partner declined. Open private details to review the reply.'),
  }
  useEffect(() => { heading.current?.focus() }, [])
  return <>
    <section className="nb-connect-thread nb-thread-stack" aria-labelledby="nb-negotiation-partner">
      <button className="nb-thread-back" type="button" onClick={close}><ArrowLeft size={18} aria-hidden />{t('Toate ofertele', 'All offers')}</button>
      <header>
        <h3 ref={heading} id="nb-negotiation-partner" tabIndex={-1}>{item.partnerName}</h3>
        <p>{item.title}</p>
      </header>
      <ol className="nb-thread-history" aria-label={t('Istoric', 'History')}>
        <li>{t('Ofertă creată', 'Offer created')} <When date={item.createdAt} /></li>
        <li>{t(offerStatus[item.status], englishStatus[item.status])} {item.repliedAt ? <When date={item.repliedAt} /> : item.expiresAt &&
          <span>{item.status === 'pending' && t('Expiră pe ', 'Expires ')}<When date={item.expiresAt} /></span>}</li>
      </ol>
      {item.status !== 'declined' && <details className="nb-thread-fold" name="nb-connect-dialog" onToggle={event => { if (event.currentTarget.open) setMail(true) }}>
        <summary><Mail size={19} aria-hidden />{t('Scrie partenerului', 'Email partner')}<ChevronRight size={18} aria-hidden /></summary>
        {mail && <div className="nib-offer nb-thread-card">
          <GmailOutreach subject={t('Colaborare: ', 'Partnership: ') + item.title}
            invitation={locale === 'ro'
              ? 'Bună, echipa ' + item.partnerName + '!\n\nPutem discuta despre o colaborare pentru „' + item.title + '”? Ce interval vi s-ar potrivi?\n\nMulțumesc!'
              : 'Hello ' + item.partnerName + ' team,\n\nCould we discuss a partnership for “' + item.title + '”? What time would work for you?\n\nThank you!'} />
        </div>}
      </details>}
    </section>
    <aside className="nb-connect-action nb-thread-stack" aria-labelledby="nb-negotiation-action">
      <h3 id="nb-negotiation-action">{t('Pasul următor', 'Next step')}</h3>
      {reviewFollowUp(item, asOf)
        ? <p className="nb-review-cue">{t('Au trecut cel puțin 48 de ore de la creare. Verifică dacă ai trimis invitația și dacă ai primit un răspuns pe e-mail înainte să revii.', 'At least 48 hours have passed since creation. Before following up, check that you sent the invitation and did not receive an email reply.')}</p>
        : <p className="nb-small">{nextStep[item.status]}</p>}
      <PrivateOffer item={item} />
      {item.status !== 'declined' && <Reminder item={item} />}
    </aside>
  </>
}

export function ConnectInbox({ visible = true }: { visible?: boolean }) {
  const { locale, t } = useLocale()
  const statuses = locale === 'ro' ? offerStatus : englishStatus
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
  function close() {
    setSelected('')
    requestAnimationFrame(() => controls.current?.focus())
  }
  return <>
    {loading && <p role="status">{t('Verificăm ofertele…', 'Checking offers…')}</p>}
    {/* Hide during revalidation; keep a draft intact when returning from Google OAuth. */}
    <div className="nb-connect nb-thread-stack" data-active={active ? 'true' : undefined} hidden={loading || !visible}>
      {failed ? <p role="alert">{t('Ofertele nu sunt disponibile. Verifică sesiunea sau încearcă din nou.', 'Offers are unavailable. Check your session or try again.')}</p>
        : !offers.length ? <p>{t('Nu ai creat încă nicio ofertă. Alege un partener în Descoperă și deschide analiza colaborării.', 'No offers yet. Choose a partner in Discover and open the partnership report.')}</p>
          : <>
            <ConnectDashboard items={matching} selected={filter} onFilter={setFilter} />
            <div className="nb-connect-workspace nb-thread-stack">
              <div className="nb-connect-list nb-thread-stack">
                <div className="nb-thread-filters">
                  <input ref={controls} className="nb-input" type="search" aria-label={t('Caută în oferte', 'Search offers')} placeholder={t('Partener sau proiect', 'Partner or project')}
                    autoComplete="off" value={query} onChange={event => setQuery(event.target.value)} />
                  <select className="nb-input" aria-label={t('Stare ofertă', 'Offer status')} value={filter} onChange={event => setFilter(event.target.value)}>
                    <option value="">{t('Toate stările', 'All statuses')}</option>
                    {Object.entries(statuses).map(([key, title]) => <option key={key} value={key}>{title}</option>)}
                  </select>
                </div>
                <p className="nb-small" role="status">{!filtered.length
                  ? t('Nicio ofertă nu corespunde filtrelor.', 'No offers match these filters.')
                  : t(`Cele mai recente oferte · ${filtered.length} din ${offers.length}`, `Recent offers · ${filtered.length} of ${offers.length}`)}</p>
                <ul className="nb-inbox">
                  {filtered.map(item => <li key={item.id}>
                    <button type="button" aria-current={active?.id === item.id ? 'true' : undefined} onClick={() => setSelected(item.id)}>
                      <strong>{item.partnerName}<ChevronRight size={19} aria-hidden /></strong>
                      <span>{item.title}</span>
                      {reviewFollowUp(item, asOf) && <span className="nb-review-cue">{t('Fără răspuns aici · 48 h+', 'No reply here · 48 h+')}</span>}
                      <small><When date={item.createdAt} /><b data-state={item.status}>{statuses[item.status]}</b></small>
                    </button>
                  </li>)}
                </ul>
              </div>
              {active && <ConnectThread key={active.id} item={active} asOf={asOf} close={close} />}
            </div>
          </>}
    </div>
    <button className="nb-button" type="button" disabled={loading} onClick={() => setRevision(n => n + 1)}>
      <RefreshCw size={17} aria-hidden />{t('Actualizează ofertele', 'Refresh offers')}
    </button>
  </>
}
