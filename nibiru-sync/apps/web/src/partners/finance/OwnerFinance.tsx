import { useEffect, useState, type FormEvent } from 'react'
import { ChevronRight } from 'lucide-react'
import { priceLines } from '../booking'
import { parseEuroCents } from '../economics'
import { FinancePanel } from './Finance'
import { useFinance, type Assumptions, type Finance } from './useFinance'
import type { AgreementInput, Breakdown, FinanceSummary, PaymentInput } from './model'

type Owner = {
  ownerToken: string
  opportunityId: string
  revision: number
  partnerName: string
  breakdown?: Breakdown
  simulation?: Assumptions
}

type Request = { action: 'summary' } | { action: 'breakdown'; data: Breakdown }
  | { action: 'agreements'; data: AgreementInput } | { action: 'payments'; data: PaymentInput }

async function ledger({ ownerToken, opportunityId, revision }: Pick<Owner, 'ownerToken' | 'opportunityId' | 'revision'>, request: Request, signal?: AbortSignal) {
  const data = request.action === 'summary' ? {} : request.data
  const response = await fetch('/api/v1/partners/finance/' + request.action, {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...data, ownerToken }), cache: 'no-store', referrerPolicy: 'no-referrer', signal,
  })
  if (!response.ok) throw new Error(String(response.status))
  const result: FinanceSummary = await response.json()
  if (result.opportunityId !== opportunityId || result.revision !== revision || result.currency !== 'EUR') throw new Error('409')
  return result
}

function message(failure: unknown, fallback: 'loadError' | 'saveError' | 'breakdownError') {
  switch (failure instanceof Error && failure.message) {
    case '401': case '403': case '404': return 'authError'
    case '409': return 'conflict'
    case '422': return fallback === 'saveError' ? 'invalid' : fallback
    default: return fallback
  }
}
type Failure = ReturnType<typeof message>

function History({ summary, finance }: { summary: FinanceSummary; finance: Finance }) {
  const { t, money, locale } = finance
  const { agreement, payments } = summary
  if (!agreement && !payments.length) return null
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' })
  return <details>
    <summary>{t.records}<ChevronRight size={17} aria-hidden /></summary>
    <p>{t.manualOnly}</p>
    <ul className="nf-history">
      {agreement && <li><strong>{t.agreement} · {money(agreement.amountCents)}</strong>
        <span>{agreement.reference} · {date.format(new Date(agreement.confirmedOn))} · V{agreement.revision}</span></li>}
      {payments.map(payment => <li key={payment.reference}><strong>{t.payment} · {money(payment.amountCents)}</strong>
        <span>{payment.reference} · {date.format(new Date(payment.paidOn))} · V{payment.revision}</span></li>)}
    </ul>
  </details>
}

type Recording = Exclude<Request, { action: 'summary' }>
type EntryProps = {
  finance: Finance
  disabled: boolean
  save: (request: Recording) => Promise<boolean>
}

// An older or revised offer can have a total but no itemization. Require the
// owner to provide all four lines; never copy terms from a previous revision.
function BreakdownForm({ proposed, finance, disabled, save }: EntryProps & { proposed: number }) {
  const { t, money } = finance
  const [values, setValues] = useState({ base: '', rights: '', exclusivity: '', other: '' })
  const [error, setError] = useState<Failure>()
  const { baseCents, rightsCents, exclusivityCents, otherCents, totalCents } =
    priceLines(values.base, values.rights, values.exclusivity, values.other)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled || totalCents !== proposed) return
    setError(undefined)
    try { await save({ action: 'breakdown', data: { baseCents, rightsCents, exclusivityCents, otherCents } }) }
    catch (failure) { setError(message(failure, 'saveError')) }
  }
  return <details>
    <summary>{t.addBreakdown}<ChevronRight size={17} aria-hidden /></summary>
    <form className="nf-stack" onSubmit={submit} autoComplete="off">
      <p>{t.priceMatch}</p>
      <div className="nf-fields">
        {(['base', 'rights', 'exclusivity', 'other'] as const).map(key =>
          <label key={key}>{t[key]} · EUR
            <input required inputMode="decimal" maxLength={14} disabled={disabled}
              value={values[key]} onChange={event => setValues({ ...values, [key]: event.target.value })} />
          </label>)}
      </div>
      <p aria-live="polite">{t.total}: <strong>{money(totalCents)}</strong> · {t.proposed}: {money(proposed)}</p>
      <p>{t.immutable}</p>
      {error && <p className="nf-error" role="alert">{t[error]}</p>}
      <button className="nib-offer-secondary" disabled={disabled || totalCents !== proposed}>{disabled ? t.saving : t.save}</button>
    </form>
  </details>
}

function RecordForm({ agreement, finance, disabled, save }: EntryProps & { agreement: boolean }) {
  const { t } = finance
  const [error, setError] = useState<Failure>()
  const [today] = useState(() => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date()))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    const form = event.currentTarget
    const values = new FormData(form)
    const amountCents = parseEuroCents(String(values.get('amount') ?? ''))
    const reference = String(values.get('reference') ?? '').trim()
    const date = String(values.get('date') ?? '')
    if (amountCents === null || (!agreement && amountCents === 0) || !reference || !date || date > today ||
        (agreement && !values.has('confirmed'))) {
      setError('invalid')
      return
    }
    const fields = { reference, amountCents, currency: 'EUR' as const }
    setError(undefined)
    try {
      if (await save(agreement
        ? { action: 'agreements', data: { ...fields, confirmedOn: date, confirmedExternally: true } }
        : { action: 'payments', data: { ...fields, paidOn: date } })) {
        form.reset()
        form.closest('details')?.removeAttribute('open')
      }
    } catch (failure) { setError(message(failure, 'saveError')) }
  }

  return <details>
    <summary>{agreement ? t.addAgreement : t.addPayment}<ChevronRight size={17} aria-hidden /></summary>
    <form className="nf-stack" onSubmit={submit} autoComplete="off">
      <p>{agreement ? t.agreementInfo : t.paymentInfo}</p>
      <div className="nf-fields">
        <label>{t.amount} · EUR<input required name="amount" inputMode="decimal" maxLength={14} disabled={disabled} /></label>
        <label>{agreement ? t.confirmedOn : t.paidOn}<input required type="date" name="date" max={today} disabled={disabled} /></label>
      </div>
      <label>{agreement ? t.reference : t.paymentRef}<input required name="reference" maxLength={120} disabled={disabled} /></label>
      {agreement && <label className="nf-check"><input type="checkbox" name="confirmed" required disabled={disabled} />{t.declared}</label>}
      <p>{t.immutable}</p>
      {error && <p className="nf-error" role="alert">{t[error]}</p>}
      <button className="nib-offer-secondary" disabled={disabled}>{disabled ? t.saving : t.save}</button>
    </form>
  </details>
}

export function OwnerFinance(owner: Owner) {
  const { ownerToken, opportunityId, revision, breakdown, partnerName } = owner
  const finance = useFinance(owner.simulation)
  const { t } = finance
  const [summary, setSummary] = useState<FinanceSummary>()
  const [error, setError] = useState<Failure>()
  const [reload, setReload] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    const ctrl = new AbortController()
    // Private and idempotent per offer revision. A retry never re-creates the
    // public link or attaches a previous version's breakdown to a counteroffer.
    const action: Request = breakdown ? { action: 'breakdown', data: breakdown } : { action: 'summary' }
    void ledger({ ownerToken, opportunityId, revision }, action, ctrl.signal).then(result => {
      if (!ctrl.signal.aborted) setSummary(result)
    }).catch((failure: unknown) => {
      if (!ctrl.signal.aborted) setError(message(failure, breakdown ? 'breakdownError' : 'loadError'))
    })
    return () => ctrl.abort()
  }, [ownerToken, opportunityId, revision, breakdown, reload])

  function refresh() {
    setSummary(undefined)
    setError(undefined)
    setSaved(false)
    setReload(value => value + 1)
  }

  async function save(request: Recording) {
    if (saving) return false
    setSaving(true)
    setSaved(false)
    try {
      setSummary(await ledger(owner, request))
      setSaved(true)
      return true
    } finally { setSaving(false) }
  }

  if (error) return <div className="nf-stack" lang={finance.lang}>
    <p role="alert" className="nf-error">{t[error]}</p>
    <button className="nib-offer-secondary" type="button" onClick={refresh}>{t.retry}</button>
  </div>
  if (!summary) return <p role="status" lang={finance.lang}>{t.loading}</p>
  return <FinancePanel finance={finance} partnerName={partnerName} summary={summary}
    payer={summary.payer} proposedCents={summary.proposedCents} breakdown={summary.breakdown}>
    {summary.payer === 'organizer' && !summary.breakdown && summary.proposedCents !== null &&
      <BreakdownForm proposed={summary.proposedCents} finance={finance} disabled={saving} save={save} />}
    <History summary={summary} finance={finance} />
    {!summary.agreement && <RecordForm key="agreement" finance={finance} agreement disabled={saving} save={save} />}
    <RecordForm key="payment" finance={finance} agreement={false} disabled={saving} save={save} />
    {saved && <p role="status">{t.saved}</p>}
    <button className="nf-refresh" disabled={saving} type="button" onClick={refresh}>{t.refresh}</button>
  </FinancePanel>
}
