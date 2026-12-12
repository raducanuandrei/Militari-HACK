import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import './offer.css'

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
  response: { action: ReplyAction; note: string; counterAmount: number | null; createdAt: string } | null
}
type Created = { ownerToken: string; recipientToken: string; expiresAt: string }

const api = '/api/v1/partners/offers'
const currency = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR', maximumFractionDigits: 2 })
const responseLabels = {
  pending: 'Așteaptă răspuns',
  expired: 'Link expirat',
  interested: 'Interes confirmat',
  declined: 'Ofertă refuzată',
  counter: 'Contraofertă primită',
}

function money(amount: number | null) {
  return amount == null ? 'De negociat' : currency.format(amount)
}

function readableDate(date: string) {
  return new Intl.DateTimeFormat('ro-RO', { dateStyle: 'medium' }).format(new Date(date))
}

function offerLink(kind: 'offer' | 'manage', token?: string) {
  const link = new URL(window.location.href)
  link.search = ''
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
    const message = status === 401 ? 'Conectează-te pentru a crea sau gestiona oferta.'
      : status === 404 ? 'Oferta nu este disponibilă. Verifică dacă linkul este complet.'
      : status === 410 ? 'Acest link a expirat. Cere organizatorului o ofertă nouă.'
      : status === 409 ? 'Oferta are deja un răspuns. Reîncarcă pagina pentru a-l vedea.'
      : status === 422 ? 'Verifică datele introduse înainte de a continua.'
      : 'Nu am putut salva sau citi oferta. Încearcă din nou.'
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

function useOffer(path: string) {
  const [snapshot, setSnapshot] = useState<OfferSnapshot>()
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const ctrl = new AbortController()
    void request<OfferSnapshot>(path, undefined, ctrl.signal).then(result => {
      if (!ctrl.signal.aborted) {
        setSnapshot(result)
        setError('')
      }
    }).catch((failure: unknown) => {
      if (!ctrl.signal.aborted) setError(failure instanceof Error ? failure.message : 'Oferta nu poate fi deschisă.')
    })
    return () => ctrl.abort()
  }, [path, revision])
  return {
    snapshot, setSnapshot, error, refresh: () => { setError(''); setRevision(value => value + 1) },
  }
}

function OfferFrame({ eyebrow, title, action, children }: { eyebrow: string; title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="nib-offer" aria-label="Ofertă de parteneriat">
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
  return (
    <dl className="nib-offer-terms">
      <div><dt>Partener propus</dt><dd>{offer.partnerName}</dd></div>
      <div><dt>{offer.cashPayer === "organizer" ? "Onorariu plătit de organizator" : "Contribuția partenerului"}</dt><dd>{money(offer.cashAmount)}</dd></div>
      <div><dt>Activare</dt><dd>{offer.activation}</dd></div>
      <div><dt>Ce include</dt><dd>{offer.deliverables}</dd></div>
    </dl>
  )
}

function ReplySummary({ snapshot }: { snapshot: OfferSnapshot }) {
  return (
    <div className="nib-offer-status" role="status">
      <strong>{responseLabels[snapshot.status]}</strong>
      {snapshot.response?.counterAmount != null && <span>Sumă propusă: {money(snapshot.response.counterAmount)}</span>}
      {snapshot.response?.note && <span>{snapshot.response.note}</span>}
      {snapshot.response?.createdAt && <small>{readableDate(snapshot.response.createdAt)}</small>}
    </div>
  )
}

function OwnerStatus({ ownerToken }: { ownerToken: string }) {
  const offer = useOffer('/owner/' + encodeURIComponent(ownerToken))
  return (
    <section className="nib-offer-card">
      <div className="nib-offer-row">
        <h2>Răspunsul partenerului</h2>
        <button type="button" className="nib-offer-secondary" onClick={offer.refresh}>Actualizează</button>
      </div>
      {offer.error && <p role="alert" className="nib-offer-error">{offer.error}</p>}
      {!offer.error && (offer.snapshot ? <>
        <p className="nib-offer-muted">{offer.snapshot.offer.title} · {offer.snapshot.offer.partnerName}</p>
        <ReplySummary snapshot={offer.snapshot} />
      </> : <p role="status">Se verifică răspunsul…</p>)}
    </section>
  )
}

export function OfferOwner({ ownerToken, onBack }: { ownerToken: string; onBack?: () => void }) {
  return (
    <OfferFrame
      eyebrow="NIBIRU SYNC / PRIVAT"
      title="Urmărește oferta"
      action={onBack ? <button className="nib-offer-secondary" onClick={onBack}>Înapoi</button>
        : <a className="nib-offer-secondary" href={offerLink('manage')}>Acasă</a>}
    >
      <OwnerStatus ownerToken={ownerToken} />
      <p className="nib-offer-muted">Acesta este linkul tău de administrare. Nu îl trimite partenerului.</p>
    </OfferFrame>
  )
}

function ShareLinks({ created, draft }: { created: Created; draft: OfferDraft }) {
  const [message, setMessage] = useState('')
  const recipientLink = offerLink('offer', created.recipientToken)
  const invitation = `Bună, echipa ${draft.partnerName}! Vrem să vă propunem o colaborare pentru „${draft.title}”. Ideea de activare: ${draft.activation}

Puteți răspunde sau propune alte condiții fără cont:
${recipientLink}

Mulțumim!`
  async function copy(value: string, copied: string) {
    try {
      await navigator.clipboard.writeText(value)
      setMessage(copied)
    } catch {
      setMessage('Copiază manual textul din câmpul corespunzător.')
    }
  }
  return (
    <section className="nib-offer-card">
      <h2>Link pregătit</h2>
      <p className="nib-offer-muted">Nu am trimis nimic. Trimite doar linkul pentru partener; oricine îl are poate răspunde o singură dată, până pe {readableDate(created.expiresAt)}.</p>
      <div className="nib-offer-form">
        <label>Link pentru partener
          <input value={recipientLink} readOnly onFocus={event => event.currentTarget.select()} />
        </label>
        <div className="nib-offer-row nib-offer-actions">
          <button type="button" className="nib-offer-primary" onClick={() => void copy(recipientLink, 'Linkul partenerului a fost copiat.')}>Copiază linkul</button>
          <a className="nib-offer-secondary" href={recipientLink} target="_blank" rel="noopener noreferrer">Deschide oferta</a>
        </div>
        <small role="status">{message}</small>
      </div>
      <details className="nib-offer-private">
        <summary>Mesaj de invitație</summary>
        <div className="nib-offer-form">
          <label>Text pentru partener
            <textarea rows={5} value={invitation} readOnly onFocus={event => event.currentTarget.select()} />
          </label>
          <button type="button" className="nib-offer-secondary" onClick={() => void copy(invitation, 'Mesajul de invitație a fost copiat.')}>Copiază invitația</button>
        </div>
      </details>
      <details className="nib-offer-private">
        <summary>Linkul meu de administrare</summary>
        <p>Salvează-l doar pentru tine, ca să poți reveni la răspuns. Nu îl distribui.</p>
        <label>Link privat
          <input value={offerLink('manage', created.ownerToken)} readOnly onFocus={event => event.currentTarget.select()} />
        </label>
      </details>
    </section>
  )
}

export function OfferComposer({ draft, onBack }: { draft: OfferDraft; onBack: () => void }) {
  const [created, setCreated] = useState<Created>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const [terms, setTerms] = useState(() => ({ activation: draft.activation, deliverables: draft.deliverables }))

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || created) return
    setPending(true)
    setError('')
    try {
      // Only public terms are forwarded, even if a caller has private deal data.
      const result = await request<Created>('', {
        title: draft.title,
        partnerName: draft.partnerName,
        cashAmount: draft.cashAmount,
        ...(draft.cashPayer ? { cashPayer: draft.cashPayer } : {}),
        activation: terms.activation.trim(),
        deliverables: terms.deliverables.trim(),
      })
      setCreated(result)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Oferta nu a putut fi creată.')
    } finally { setPending(false) }
  }

  return (
    <OfferFrame
      eyebrow="NIBIRU SYNC / OFERTĂ"
      title={created ? 'Oferta este gata' : 'Pregătește oferta'}
      action={<button type="button" className="nib-offer-secondary" onClick={onBack}>Înapoi</button>}
    >
      {created ? <>
        <ShareLinks created={created} draft={{ ...draft, ...terms }} />
        <OwnerStatus ownerToken={created.ownerToken} />
      </> : (
        <form className="nib-offer-card nib-offer-form" onSubmit={event => void create(event)}>
          <div>
            <h2>{draft.title}</h2>
            <p className="nib-offer-muted">Pentru {draft.partnerName} · {money(draft.cashAmount)}</p>
          </div>
          <label>Activarea propusă
            <textarea required maxLength={1000} rows={3} value={terms.activation} onChange={event => setTerms({ ...terms, activation: event.target.value })} />
          </label>
          <label>Ce include oferta
            <textarea required maxLength={1000} rows={4} value={terms.deliverables} onChange={event => setTerms({ ...terms, deliverables: event.target.value })} />
          </label>
          <p className="nib-offer-muted">Doar aceste condiții intră în ofertă; costurile, marja și calculele tale interne nu se trimit. Nu include date personale sau termeni confidențiali.</p>
          {error && <p className="nib-offer-error" role="alert">{error}</p>}
          <button className="nib-offer-primary" disabled={pending || !terms.activation.trim() || !terms.deliverables.trim()}>{pending ? 'Se creează…' : 'Creează link privat'}</button>
        </form>
      )}
    </OfferFrame>
  )
}

export function OfferRecipient({ token }: { token: string }) {
  const path = '/reply/' + encodeURIComponent(token)
  const offer = useOffer(path)
  const [action, setAction] = useState<ReplyAction>()
  const [counter, setCounter] = useState('')
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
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
      setError(failure instanceof Error ? failure.message : 'Răspunsul nu a putut fi salvat.')
    } finally { setSending(false) }
  }

  return (
    <OfferFrame eyebrow="NIBIRU SYNC / INVITAȚIE" title={offer.snapshot?.offer.title ?? 'Ofertă de parteneriat'}>
      {offer.error && <p role="alert" className="nib-offer-error">{offer.error}</p>}
      {!offer.snapshot && !offer.error && <p role="status">Se încarcă oferta…</p>}
      {offer.snapshot && <>
        <section className="nib-offer-card">
          <h2>Propunerea pe scurt</h2>
          <Terms offer={offer.snapshot.offer} />
          <p className="nib-offer-muted">Valabilă până pe {readableDate(offer.snapshot.expiresAt)}. Răspunsul nu este un contract și nu inițiază o plată.</p>
        </section>
        {offer.snapshot.status !== 'pending' ? (
          <section className="nib-offer-card">
            <h2>Răspuns înregistrat</h2>
            <ReplySummary snapshot={offer.snapshot} />
          </section>
        ) : (
          <form className="nib-offer-card nib-offer-form" onSubmit={event => void send(event)}>
            <fieldset>
              <legend>Cum vrei să răspunzi?</legend>
              <div className="nib-offer-choices">
                {([['interested', 'Mă interesează'], ['declined', 'Refuz'], ['counter', 'Propun altceva']] as const).map(([value, label]) => (
                  <label key={value} className="nib-offer-choice">
                    <input type="radio" name="reply-action" value={value} checked={action === value} onChange={() => { setAction(value); setError('') }} />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>
            {action === 'counter' && <label>Sumă propusă în EUR (opțional)
              <input type="number" min="0" max="10000000" step="0.01" value={counter} onChange={event => setCounter(event.target.value)} />
            </label>}
            {action && <>
              <label>{action === 'counter' ? 'Ce ai schimba? (poți răspunde fără sumă)' : 'Notă (opțională)'}
                <textarea rows={3} maxLength={600} value={note} onChange={event => setNote(event.target.value)} />
              </label>
              <p className="nib-offer-muted">Mesajul se salvează pentru organizator. Nu adăuga date personale. Poți răspunde o singură dată.</p>
            </>}
            {error && <p className="nib-offer-error" role="alert">{error}</p>}
            <button type="submit" className="nib-offer-primary" disabled={sending || !ready}>{sending ? 'Se salvează…' : 'Înregistrează răspunsul'}</button>
          </form>
        )}
      </>}
    </OfferFrame>
  )
}
