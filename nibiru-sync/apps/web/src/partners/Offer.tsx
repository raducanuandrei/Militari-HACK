import { useLocale, type Locale } from '../i18n/locale'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import './offer.css'
import { GmailOutreach } from './GmailOutreach'
import type { DealOfferDraft } from './Deal'
import { parseEuroCents } from './economics'
import { FinancePanel } from './finance/Finance'
import { useFinance, type Assumptions } from './finance/useFinance'
import { OwnerFinance } from './finance/OwnerFinance'
import { publicTerms, type Breakdown } from './finance/model'
import { ContractPanel } from '../contracts/ContractPanel'

export type OfferDraft = {
  title: string
  partnerName: string
  cashAmount: number | null
  cashPayer?: "organizer" | "partner"
  activation: string
  deliverables: string
}

type ReplyAction = 'interested' | 'declined' | 'counter'
type OfferSnapshot = {
  offer: OfferDraft
  createdAt: string
  expiresAt: string
  status: 'pending' | 'expired' | ReplyAction
  negotiation?: {
    id: string; revised: boolean; canRevise: boolean
    priorVersions: { createdAt: string; repliedAt: string }[]
  }
  response: { action: ReplyAction; note: string; counterAmount: number | null; createdAt: string } | null
}
type Created = { ownerToken: string; recipientToken: string; expiresAt: string }
// The recipient's language is fixed at submission, never stored in the offer.
type SharedLink = Created & { language: Locale }

const api = '/api/v1/partners/offers'
function useOfferCopy() {
  const { t, locale } = useLocale()
  const tag = locale === 'en' ? 'en-GB' : 'ro-RO'
  const responseLabels = {
    pending: t('Așteaptă răspuns', 'Awaiting reply'),
    expired: t('Link expirat', 'Link expired'),
    interested: t('Interes confirmat', 'Interested'),
    declined: t('Ofertă refuzată', 'Offer declined'),
    counter: t('Contraofertă primită', 'Counteroffer received'),
  }
  function money(amount: number | null) {
    return amount == null ? t('De negociat', 'Negotiable')
      : new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 }).format(amount)
  }
  function readableDate(date: string) {
    return new Intl.DateTimeFormat(tag, { dateStyle: 'medium' }).format(new Date(date))
  }
  return { locale, t, responseLabels, money, readableDate }
}

// Store codes, not translated or server-provided messages. Switching language
// must not retry a request, leak private terms, or discard an edited offer.
const failures = {
  session: ['Conectează-te pentru a crea sau gestiona oferta.', 'Sign in to create or manage this offer.'],
  missing: ['Oferta nu este disponibilă. Verifică dacă linkul este complet.', 'Offer unavailable. Check that you have the full link.'],
  expired: ['Acest link a expirat. Cere organizatorului o ofertă nouă.', 'This link has expired. Ask the organizer for a new offer.'],
  revision: ['Verifică ultima versiune. Această ofertă nu mai poate fi revizuită.', 'Check the latest version. You can no longer revise this offer.'],
  replied: ['Oferta are deja un răspuns. Reîncarcă pagina pentru a-l vedea.', 'This offer already has a reply. Refresh the page to view it.'],
  invalid: ['Verifică datele introduse înainte de a continua.', 'Check your entries before continuing.'],
  other: ['Nu am putut salva sau citi oferta. Încearcă din nou.', 'Could not save or load this offer. Try again.'],
  wrong: ['Acest link nu aparține ofertei selectate.', 'This link does not belong to the selected offer.'],
} as const
type FailureCode = keyof typeof failures

class OfferError extends Error {
  code: FailureCode
  constructor(code: FailureCode) {
    super(code)
    this.code = code
  }
}

function failureCode(error: unknown): FailureCode {
  return error instanceof OfferError ? error.code : 'other'
}

function offerLink(kind: 'offer' | 'manage', token?: string, locale?: Locale) {
  const link = new URL(window.location.href)
  link.search = ''
  if (kind === 'offer' && locale) link.searchParams.set('lang', locale)
  link.hash = token ? kind + '=' + encodeURIComponent(token) : ''
  return link.toString()
}

async function request<T>(path = '', payload?: unknown, signal?: AbortSignal): Promise<T> {
  const response = await fetch(api + path, {
    method: payload === undefined ? 'GET' : 'POST',
    credentials: 'same-origin',
    headers: payload === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: payload === undefined ? undefined : JSON.stringify(payload),
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    signal,
  })
  if (!response.ok) {
    const status = response.status
    throw new OfferError(status === 401 ? 'session'
      : status === 404 ? 'missing'
      : status === 410 ? 'expired'
      : status === 409 && path === '/revisions' ? 'revision'
      : status === 409 ? 'replied'
      : status === 422 ? 'invalid'
      : 'other')
  }
  return response.json() as Promise<T>
}

function useOffer(path: string) {
  const [snapshot, setSnapshot] = useState<OfferSnapshot>()
  const [error, setError] = useState<FailureCode | ''>('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    void request<OfferSnapshot>(path, undefined, ctrl.signal).then(result => {
      if (!ctrl.signal.aborted) {
        setSnapshot(result)
        setError('')
      }
    }).catch((failure: unknown) => {
      if (!ctrl.signal.aborted) {
        // A failed authorization must not flash the previous terms on retry.
        setSnapshot(undefined)
        setError(failureCode(failure))
      }
    })
    return () => ctrl.abort()
  }, [path, revision])
  return {
    snapshot, setSnapshot, error, refresh: () => { setError(''); setRevision(value => value + 1) },
  }
}

function OfferFrame({ eyebrow, title, action, children }: { eyebrow: string; title: string; action?: ReactNode; children: ReactNode }) {
  const { t } = useLocale()
  return (
    <main className="nib-offer" aria-label={t('Ofertă de parteneriat', 'Partnership offer')}>
      <header className="nib-offer-head">
        <div>
          <p className="nib-offer-eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
        </div>
        {action}
      </header>
      {children}
    </main>
  )
}

function Terms({ offer }: { offer: OfferDraft }) {
  const { t, money } = useOfferCopy()
  return (
    <dl className="nib-offer-terms">
      <div><dt>{t('Partener propus', 'Proposed partner')}</dt><dd>{offer.partnerName}</dd></div>
      <div><dt>{offer.cashPayer === "organizer" ? t('Onorariu plătit de organizator', 'Fee paid by organizer') : t('Contribuția partenerului', 'Partner contribution')}</dt><dd>{money(offer.cashAmount)}</dd></div>
      <div><dt>{t('Activare', 'Activation')}</dt><dd>{offer.activation}</dd></div>
      <div><dt>{t('Ce include', 'Included')}</dt><dd>{offer.deliverables}</dd></div>
    </dl>
  )
}

function ReplySummary({ snapshot }: { snapshot: OfferSnapshot }) {
  const { t, money, responseLabels, readableDate } = useOfferCopy()
  return (
    <div className="nib-offer-status" role="status">
      <strong>{responseLabels[snapshot.status]}</strong>
      {snapshot.response?.counterAmount != null && <span>{t('Sumă propusă:', 'Proposed amount:')} {money(snapshot.response.counterAmount)}</span>}
      {snapshot.response?.note && <span>{snapshot.response.note}</span>}
      {snapshot.response?.createdAt && <small>{readableDate(snapshot.response.createdAt)}</small>}
    </div>
  )
}

function RevisionForm({ snapshot, ownerToken, version, onCreated }: {
  snapshot: OfferSnapshot; ownerToken: string; version: number; onCreated: (token: string) => void
}) {
  const { t, money, locale } = useOfferCopy()
  const { offer, response } = snapshot
  const [amount, setAmount] = useState(String(offer.cashAmount ?? ''))
  const [activation, setActivation] = useState(offer.activation)
  const [deliverables, setDeliverables] = useState(offer.deliverables)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<FailureCode | ''>('')
  const [created, setCreated] = useState<SharedLink>()
  const terms = { cashAmount: amount === '' ? null : Number(amount), activation: activation.trim(), deliverables: deliverables.trim() }
  const changed = terms.cashAmount !== offer.cashAmount || terms.activation !== offer.activation || terms.deliverables !== offer.deliverables

  async function revise(event: FormEvent) {
    event.preventDefault()
    if (pending || created || !changed) return
    setPending(true)
    setError('')
    try {
      const result = await request<Created>('/revisions', { ownerToken, ...terms })
      setCreated({ ...result, language: locale })
      onCreated(result.ownerToken)
    } catch (failure) {
      setError(failureCode(failure))
    } finally { setPending(false) }
  }

  if (created) return <>
    <p role="status">{t(`Versiunea ${version} a fost creată. Salvează noul link de administrare înainte să pleci.`, `Version ${version} is ready. Save the new management link before leaving.`)}</p>
    <ShareLinks created={created} draft={{ ...offer, ...terms }} />
  </>
  if (!snapshot.negotiation?.canRevise) return null
  return <details className="nib-offer-private">
    <summary>{t('Revizuiește propunerea', 'Revise proposal')}</summary>
    <form className="nib-offer-form" onSubmit={revise}>
      <p>{t('Numai condițiile noi ajung la partener. Versiunea anterioară rămâne neschimbată. Nu trimitem automat niciun mesaj.', 'Your partner sees only the new terms. The previous version stays unchanged. No email is sent automatically.')}</p>
      <label>{offer.cashPayer === 'organizer' ? t('Onorariu', 'Fee') : t('Contribuție', 'Contribution')} {t('în EUR (opțional)', 'in EUR (optional)')}
        <input disabled={pending} type="number" step="0.01" min={0} max={10000000} value={amount} onChange={event => setAmount(event.target.value)} />
      </label>
      {response?.counterAmount != null && <button className="nib-offer-secondary" type="button" disabled={pending}
        onClick={() => setAmount(String(response.counterAmount))}>{t('Preia suma propusă:', 'Use proposed amount:')} {money(response.counterAmount)}</button>}
      <label>{t('Activarea propusă', 'Proposed activation')}
        <textarea disabled={pending} required maxLength={1000} rows={3} value={activation} onChange={event => setActivation(event.target.value)} />
      </label>
      <label>{t('Ce include oferta', 'Deliverables')}
        <textarea disabled={pending} required maxLength={1000} rows={3} value={deliverables} onChange={event => setDeliverables(event.target.value)} />
      </label>
      {error && <p className="nib-offer-error" role="alert">{t(failures[error][0], failures[error][1])}</p>}
      <button className="nib-offer-primary" disabled={pending || !changed || !terms.activation || !terms.deliverables}>
        {pending ? t('Se creează…', 'Creating…') : t('Creează versiunea ', 'Create version ') + version}
      </button>
    </form>
  </details>
}

export function OwnerStatus({ ownerToken, expectedId, breakdown, simulation }: {
  ownerToken: string; expectedId?: string; breakdown?: Breakdown; simulation?: Assumptions
}) {
  const [revisedToken, setRevisedToken] = useState<string>()
  const { t, responseLabels, readableDate } = useOfferCopy()
  const offer = useOffer('/owner/' + encodeURIComponent(ownerToken))
  const { snapshot } = offer
  const negotiation = snapshot?.negotiation
  const version = (negotiation?.priorVersions.length || 0) + 1
  const error = offer.error || (snapshot && expectedId && negotiation?.id !== expectedId
    ? 'wrong' : '')
  return (
    <section className="nib-offer-card">
      <div className="nib-offer-row">
        <h2>{t('Răspunsul partenerului', 'Partner reply')}</h2>
        <button type="button" className="nib-offer-secondary" onClick={offer.refresh}>{t('Actualizează', 'Refresh')}</button>
      </div>
      {error ? <p role="alert" className="nib-offer-error">{t(failures[error][0], failures[error][1])}</p> : (snapshot ? <>
        <p className="nib-offer-muted">{snapshot.offer.title} · {snapshot.offer.partnerName}{negotiation && ' · V' + version}</p>
        <ReplySummary snapshot={snapshot} />
        {negotiation && <ContractPanel key={ownerToken} opportunityId={negotiation.id}
          ownerToken={ownerToken} canRequest={snapshot.status === 'interested'} />}
        {negotiation && <>
          <details className="nib-offer-private">
            <summary>{t('Condițiile propuse', 'Proposed terms')} · V{version}</summary>
            <Terms offer={snapshot.offer} />
          </details>
          {version > 1 && <details className="nib-offer-private">
            <summary>{t('Istoricul versiunilor', 'Version history')}</summary>
            {negotiation.priorVersions.map((previous, index) =>
              <p key={index}>V{index + 1} · {readableDate(previous.createdAt)} · {t('Contraofertă pe', 'Counteroffer on')} {readableDate(previous.repliedAt)}</p>)}
            <p>V{version} · {readableDate(snapshot.createdAt)} · {responseLabels[snapshot.status]}</p>
          </details>}
          {negotiation.revised && <p className="nib-offer-muted">{t('Există o versiune mai nouă. Folosește linkul ei de administrare.', 'A newer version is available. Use its management link.')}</p>}
        </>}
      </> : <p role="status">{t('Se verifică răspunsul…', 'Checking for a reply…')}</p>)}
      {!error && snapshot?.status === 'counter' && negotiation && <RevisionForm key={ownerToken} snapshot={snapshot} ownerToken={ownerToken} version={version + 1} onCreated={setRevisedToken} />}
      {!error && snapshot && negotiation && (!negotiation.revised || revisedToken) &&
        <OwnerFinance key={revisedToken ?? ownerToken} ownerToken={revisedToken ?? ownerToken}
          opportunityId={negotiation.id} revision={revisedToken ? version + 1 : version}
          partnerName={snapshot.offer.partnerName} breakdown={revisedToken ? undefined : breakdown}
          simulation={revisedToken ? undefined : simulation} />}
    </section>
  )
}

export function OfferOwner({ ownerToken, onBack }: { ownerToken: string; onBack?: () => void }) {
  const { t } = useLocale()
  return (
    <OfferFrame
      eyebrow={t('SYNQ / PRIVAT', 'SYNQ / PRIVATE')}
      title={t('Urmărește oferta', 'Track offer')}
      action={onBack ? <button className="nib-offer-secondary" onClick={onBack}>{t('Înapoi', 'Back')}</button>
        : <a className="nib-offer-secondary" href={offerLink('manage')}>{t('Acasă', 'Home')}</a>}
    >
      <OwnerStatus key={ownerToken} ownerToken={ownerToken} />
      <p className="nib-offer-muted">{t('Acesta este linkul tău de administrare. Nu îl trimite partenerului.', 'This is your private management link. Do not send it to your partner.')}</p>
    </OfferFrame>
  )
}

function ShareLinks({ created, draft }: { created: SharedLink; draft: OfferDraft }) {
  const { t, readableDate } = useOfferCopy()
  const [message, setMessage] = useState<'copied' | 'manual'>()
  const recipientLink = offerLink('offer', created.recipientToken, created.language)
  const invitation = t(`Bună, echipa ${draft.partnerName}! Vrem să vă propunem o colaborare pentru „${draft.title}”. Ideea de activare: ${draft.activation}

Puteți răspunde sau propune alte condiții în SYNQ, fără cont:
${recipientLink}

Mulțumim!`, `Hello ${draft.partnerName} team! We would like to propose a partnership for “${draft.title}”. Proposed activation: ${draft.activation}

Reply or suggest different terms in SYNQ without an account:
${recipientLink}

Thank you!`)
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value)
      setMessage('copied')
    } catch {
      setMessage('manual')
    }
  }
  return (
    <section className="nib-offer-card">
      <h2>{t('Link pregătit', 'Link ready')}</h2>
      <p className="nib-offer-muted">{t('Nu am trimis nimic. Trimite doar linkul pentru partener; oricine îl are poate răspunde o singură dată, până pe', 'Nothing has been sent. Share only the partner link. Anyone with it can reply once, until')} {readableDate(created.expiresAt)}.</p>
      <div className="nib-offer-form">
        <label>{t('Link pentru partener', 'Partner link')}
          <input value={recipientLink} readOnly onFocus={event => event.currentTarget.select()} />
        </label>
        <div className="nib-offer-row nib-offer-actions">
          <button type="button" className="nib-offer-primary" onClick={() => void copy(recipientLink)}>{t('Copiază linkul', 'Copy link')}</button>
          <a className="nib-offer-secondary" href={recipientLink} target="_blank" rel="noopener noreferrer">{t('Deschide oferta', 'Open offer')}</a>
        </div>
        <small role="status">{message === 'copied' ? t('Linkul partenerului a fost copiat.', 'Partner link copied.')
          : message === 'manual' ? t('Copiază manual textul din câmpul corespunzător.', 'Copy the link manually from the field above.') : null}</small>
      </div>
      <details className="nib-offer-private">
        <summary>{t('Mesaj de invitație', 'Invitation email')}</summary>
        <GmailOutreach subject={t('Propunere de parteneriat: ', 'Partnership proposal: ') + draft.title} invitation={invitation} />
      </details>
      <details className="nib-offer-private">
        <summary>{t('Linkul meu de administrare', 'My management link')}</summary>
        <p>{t('Salvează-l doar pentru tine, ca să poți reveni la răspuns. Nu îl distribui.', 'Save this link to check for replies. Do not share it.')}</p>
        <label>{t('Link privat', 'Private link')}
          <input value={offerLink('manage', created.ownerToken)} readOnly onFocus={event => event.currentTarget.select()} />
        </label>
      </details>
    </section>
  )
}

export function OfferComposer({ draft, onBack }: {
  draft: DealOfferDraft; onBack: () => void
}) {
  const finance = useFinance(draft.simulation)
  const { t, money, locale } = useOfferCopy()
  const [created, setCreated] = useState<SharedLink>()
  const [error, setError] = useState<FailureCode | ''>('')
  const [pending, setPending] = useState(false)
  const [terms, setTerms] = useState(() => ({ title: draft.title.trim(), activation: draft.activation, deliverables: draft.deliverables }))
  const shareable = publicTerms({ ...draft, ...terms, title: terms.title.trim() })
  const valid = Boolean(shareable.title && shareable.activation && shareable.deliverables)

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || created || !valid) return
    setPending(true)
    setError('')
    try {
      const result = await request<Created>('', shareable)
      setCreated({ ...result, language: locale })
    } catch (failure) {
      setError(failureCode(failure))
    } finally { setPending(false) }
  }

  return (
    <OfferFrame
      eyebrow={t('SYNQ / OFERTĂ', 'SYNQ / OFFER')}
      title={created ? t('Oferta este gata', 'Your offer is ready') : t('Pregătește oferta', 'Prepare an offer')}
      action={<button type="button" className="nib-offer-secondary" onClick={onBack}>{t('Înapoi', 'Back')}</button>}
    >
      {created ? <>
        <ShareLinks created={created} draft={shareable} />
        <OwnerStatus key={created.ownerToken} ownerToken={created.ownerToken} breakdown={draft.breakdown} simulation={finance.inputs} />
      </> : <>
        <FinancePanel finance={finance} payer={draft.cashPayer ?? 'partner'} partnerName={draft.partnerName}
          proposedCents={parseEuroCents(String(draft.cashAmount ?? ''))} breakdown={draft.breakdown} />
        <form className="nib-offer-card nib-offer-form" onSubmit={event => void create(event)}>
          <div>
            {draft.title.trim() ? <h2>{shareable.title}</h2> : (
              <label>{t('Numele proiectului pentru partener', 'Project name for the partner')}
                <input required maxLength={120} disabled={pending} value={terms.title} onChange={event => setTerms({ ...terms, title: event.target.value })} />
              </label>
            )}
            <p className="nib-offer-muted">{t('Pentru', 'For')} {draft.partnerName} · {money(draft.cashAmount)}</p>
          </div>
          <label>{t('Activarea propusă', 'Proposed activation')}
            <textarea required disabled={pending} maxLength={1000} rows={3} value={terms.activation} onChange={event => setTerms({ ...terms, activation: event.target.value })} />
          </label>
          <label>{t('Ce include oferta', 'Deliverables')}
            <textarea required disabled={pending} maxLength={1000} rows={4} value={terms.deliverables} onChange={event => setTerms({ ...terms, deliverables: event.target.value })} />
          </label>
          <p className="nib-offer-muted">{t('Doar aceste condiții intră în ofertă; costurile, marja și calculele tale interne nu se trimit. Nu include date personale sau termeni confidențiali.', 'Only these terms will be shared. Internal costs, margins and calculations stay private. Do not include personal data or confidential terms.')}</p>
          {error && <p className="nib-offer-error" role="alert">{t(failures[error][0], failures[error][1])}</p>}
          <button className="nib-offer-primary" disabled={pending || !valid}>{pending ? t('Se creează…', 'Creating…') : t('Creează link privat', 'Create private link')}</button>
        </form>
      </>}
    </OfferFrame>
  )
}

export function OfferRecipient({ token }: { token: string }) {
  const { t, readableDate } = useOfferCopy()
  const path = '/reply/' + encodeURIComponent(token)
  const offer = useOffer(path)
  const [action, setAction] = useState<ReplyAction>()
  const [counter, setCounter] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<FailureCode | ''>('')
  const ready = action && (action !== 'counter' || counter !== '' || note.trim())

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!action || !ready || sending) return
    setSending(true)
    setError('')
    try {
      const updated = await request<OfferSnapshot>(path, {
        action, counterAmount: action === 'counter' && counter !== '' ? Number(counter) : null,
        note: note.trim(),
      })
      offer.setSnapshot(updated)
    } catch (failure) {
      setError(failureCode(failure))
    } finally { setSending(false) }
  }

  return (
    <OfferFrame eyebrow={t('SYNQ / INVITAȚIE', 'SYNQ / INVITATION')} title={offer.snapshot?.offer.title ?? t('Ofertă de parteneriat', 'Partnership offer')}>
      {offer.error && <p role="alert" className="nib-offer-error">{t(failures[offer.error][0], failures[offer.error][1])}</p>}
      {!offer.snapshot && !offer.error && <p role="status">{t('Se încarcă oferta…', 'Loading offer…')}</p>}
      {offer.snapshot && <>
        <section className="nib-offer-card">
          <h2>{t('Propunerea pe scurt', 'Offer summary')}</h2>
          <Terms offer={offer.snapshot.offer} />
          <p className="nib-offer-muted">{t('Valabilă până pe', 'Valid until')} {readableDate(offer.snapshot.expiresAt)}. {t('Răspunsul nu este un contract și nu inițiază o plată.', 'Your reply is not a contract and does not trigger a payment.')}</p>
        </section>
        {offer.snapshot.status !== 'pending' ? (
          <section className="nib-offer-card">
            <h2>{offer.snapshot.status === 'expired' ? t('Ofertă expirată', 'Offer expired') : t('Răspuns înregistrat', 'Reply recorded')}</h2>
            <ReplySummary snapshot={offer.snapshot} />
          </section>
        ) : (
          <form className="nib-offer-card nib-offer-form" onSubmit={event => void send(event)}>
            <fieldset>
              <legend>{t('Cum vrei să răspunzi?', 'How would you like to respond?')}</legend>
              <div className="nib-offer-choices">
                {([['interested', t('Mă interesează', 'Interested')], ['declined', t('Refuz', 'Decline')], ['counter', t('Propun altceva', 'Make a counteroffer')]] as const).map(([value, label]) => (
                  <label key={value} className="nib-offer-choice">
                    <input type="radio" name="reply-action" value={value} checked={action === value} onChange={() => { setAction(value); setError('') }} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {action === 'counter' && <label>{t('Sumă propusă în EUR (opțional)', 'Proposed amount in EUR (optional)')}
              <input type="number" min="0" max="10000000" step="0.01" value={counter} onChange={event => setCounter(event.target.value)} />
            </label>}
            {action && <>
              <label>{action === 'counter' ? t('Ce ai schimba? (poți răspunde fără sumă)', 'What would you change? You can reply without an amount.') : t('Notă (opțională)', 'Note (optional)')}
                <textarea rows={3} maxLength={600} value={note} onChange={event => setNote(event.target.value)} />
              </label>
              <p className="nib-offer-muted">{t('Mesajul se salvează pentru organizator. Nu adăuga date personale. Poți răspunde o singură dată.', 'The organizer will see this message. Do not add personal data. You can only reply once.')}</p>
            </>}
            {error && <p className="nib-offer-error" role="alert">{t(failures[error][0], failures[error][1])}</p>}
            <button type="submit" className="nib-offer-primary" disabled={sending || !ready}>{sending ? t('Se salvează…', 'Saving…') : t('Înregistrează răspunsul', 'Submit reply')}</button>
          </form>
        )}
      </>}
    </OfferFrame>
  )
}
