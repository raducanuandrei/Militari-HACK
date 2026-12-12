import type { ReactNode } from 'react'
import { ChevronRight, LockKeyhole } from 'lucide-react'
import { bookingScenario } from '../booking'
import { parseCustomers, parseEuroCents, payerCosts, scenarioEconomics, type DealResult } from '../economics'
import type { Finance } from './useFinance'
import { financeMetrics } from './metrics'
import type { Breakdown, FinanceSummary, Party } from './model'
import './finance.css'

function Metrics({ rows }: { rows: [string, string][] }) {
  return <dl className="nf-metrics">
    {rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
  </dl>
}

function Scenario({ finance, proposed, payer, sponsor }: { finance: Finance; proposed: number | null; payer: Party; sponsor?: DealResult }) {
  const { t, money, inputs, setInputs, roi, locale } = finance
  const { margin, expenses, customers, revenue, emv } = inputs
  const costs = sponsor ?? payerCosts(proposed, parseEuroCents(inputs.activationCost ?? ''), parseEuroCents(inputs.productCost ?? ''))
  const result = payer === 'partner' ? scenarioEconomics(costs, margin, customers, revenue)
    : bookingScenario(proposed, expenses, margin, customers, revenue)
  const { measuredRevenueCents, measuredRoi, emvCents } = financeMetrics(emv)
  const count = result.breakEvenCustomers
  const threshold = count == null ? t.unknown : [count.toLocaleString(locale), count === 1 ? t.oneCustomer : t.customerUnit].join(' ')

  function field(key: keyof typeof inputs, label: string) {
    const value = inputs[key] ?? ''
    const people = key === 'customers'
    const invalid = !!value.trim() && (people ? parseCustomers(value) : parseEuroCents(value)) === null
    return <label>{label}{!people && ' · EUR'}
      <input className="nb-input" type="text" inputMode={people ? 'numeric' : 'decimal'} maxLength={14}
        value={value} placeholder={t.unknown} aria-invalid={invalid}
        onChange={event => setInputs({ ...inputs, [key]: event.target.value })} />
      {invalid && <span className="nf-error">{people ? t.customersError : t.amountError}</span>}
    </label>
  }

  return <details>
    <summary>{t.scenario}<ChevronRight size={17} aria-hidden /></summary>
    <div className="nf-stack">
      <p>{t.assumptions} {sponsor && t.sponsorCosts}</p>
      <div className="nf-fields">
        {payer === 'organizer' && field('expenses', t.costs)}
        {payer === 'partner' && !sponsor && <>{field('activationCost', t.activationCost)}{field('productCost', t.productCost)}</>}
        {field('margin', t.margin)}
        {field('customers', t.incremental)}
        {field('revenue', t.revenuePerCustomer)}
      </div>
      <p>{t.customerHint}</p>
      <div className="nf-result" aria-live="polite">
        <strong>{t.breakEven}: {result.breakEvenImpossible ? t.impossible : threshold}</strong>
        <Metrics rows={[
          [t.investment, money(result.costCents)], [t.scenarioRevenue, money(result.revenueCents)],
          [t.scenarioContribution, money(result.contributionCents)], [t.scenarioNet, money(result.netCents)],
          [t.scenarioRoi, roi(result.roi)],
        ]} />
      </div>
      <p>{t.formula}</p>
      <h3>{t.measured}</h3>
      <p>{t.noVerified}</p>
      <Metrics rows={[[t.measuredRevenue, money(measuredRevenueCents)], [t.measuredRoi, roi(measuredRoi)]]} />
      {field('emv', t.emv)}
      <p>{emvCents !== null && <strong>{money(emvCents)} · </strong>}{t.emvHint}</p>
    </div>
  </details>
}

type PanelProps = {
  finance: Finance
  partnerName: string
  proposedCents: number | null
  payer: Party
  breakdown?: Breakdown | null
  summary?: FinanceSummary
  sponsor?: DealResult
  children?: ReactNode
}

export function FinancePanel({ finance, partnerName, proposedCents, payer, breakdown, summary, sponsor, children }: PanelProps) {
  const { lang, t, money } = finance
  const party = (role: Party) => role === 'organizer' ? t.organizer : partnerName || t.partner
  const payee = summary?.payee ?? (payer === 'organizer' ? 'partner' : 'organizer')
  const agreement = summary?.agreement
  const overpaid = summary?.recordedCents != null && summary.committedCents !== null && summary.recordedCents > summary.committedCents
  const total: [string, string] = [t.total, money(proposedCents)]
  return <section className="nf-panel" lang={lang} aria-label={t.title}>
    <header>
      <h2>{t.title}</h2>
      <span><LockKeyhole size={13} aria-hidden />{t.private}</span>
    </header>
    <p>{t.payer}: <strong>{party(payer)}</strong> · {t.payee}: <strong>{party(payee)}</strong> · EUR</p>
    <dl className="nf-cards" aria-live="polite">
      <div><dt>{t.proposed}</dt><dd>{money(proposedCents)}<small>{summary ? t.proposal + ' · V' + summary.revision : t.draft}</small></dd></div>
      <div><dt>{t.committed}</dt><dd>{money(summary?.committedCents ?? null)}
        <small>{agreement ? t.confirmed + ' · ' + t.manual + ' · V' + agreement.revision : t.noAgreement}</small></dd></div>
      <div><dt>{t.payments}</dt><dd>{money(summary?.recordedCents ?? null)}
        <small>{summary?.recordedStatus ? t.manual : t.noPayments}</small></dd></div>
    </dl>
    <p>{t.disclaimer}</p>
    {summary && <p>{t.outstanding}: <strong>{money(summary.outstandingCents)}</strong>
      {summary.outstandingCents === null && ' · ' + t.pendingBalance}
      {overpaid && ' · ' + t.overpaid}</p>}
    <div className="nf-pricing">
      <h3>{t.breakdown}</h3>
      {payer === 'partner' ? <Metrics rows={[[t.sponsorship, money(proposedCents)], total]} />
        : <Metrics rows={[[t.base, money(breakdown?.baseCents ?? null)], [t.rights, money(breakdown?.rightsCents ?? null)],
          [t.exclusivity, money(breakdown?.exclusivityCents ?? null)], [t.other, money(breakdown?.otherCents ?? null)], total]} />}
      {payer === 'organizer' && !breakdown && <p>{t.noBreakdown}</p>}
    </div>
    {children}
    <Scenario finance={finance} proposed={proposedCents} payer={payer} sponsor={sponsor} />
  </section>
}
