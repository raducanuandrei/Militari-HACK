import { CheckCircle2, Info } from 'lucide-react'
import type { ReactNode } from 'react'
import { FORMAT_LABEL, formatDate } from '../engine/labels'
import { formatEur, RIGHTS_LABEL } from '../engine/pricing'
import type { Evaluation, Moment, Talent } from '../engine/types'

/** Semnătura vizuală: biletul de deal. Arată momentul ales și prețul defalcat. */
/** Cadranul de buget (inspirat de cadranul de climă din template): cât din buget consumă momentul. */
function BudgetDial({ total, budget }: { total: number; budget: number }) {
  const r = 52
  const c = 2 * Math.PI * r
  const share = budget > 0 ? Math.min(total / budget, 1) : 0
  return (
    <div className="dial" role="img" aria-label={`${formatEur(total)} din bugetul de ${formatEur(budget)}`}>
      <svg viewBox="0 0 128 128" aria-hidden>
        <circle cx="64" cy="64" r={r} className="dial__track" />
        <circle
          cx="64"
          cy="64"
          r={r}
          className="dial__arc"
          strokeDasharray={`${c * share} ${c}`}
          transform="rotate(-90 64 64)"
        />
      </svg>
      <div className="dial__center" aria-hidden>
        <span className="dial__value">{Math.round(share * 100)}%</span>
        <span className="dial__cap">din buget</span>
      </div>
    </div>
  )
}

export function Ticket({
  moment,
  talent,
  ev,
  budgetEur,
  children,
}: {
  moment: Moment
  talent?: Talent
  ev: Evaluation
  budgetEur?: number
  children?: ReactNode
}) {
  const p = ev.price
  return (
    <article className="ticket" aria-label="Biletul de deal">
      <div className="ticket__head">
        <p className="eyebrow">Moment ales</p>
        <h2 className="ticket__title">{moment.title}</h2>
        <p className="muted">
          {talent?.name} · {moment.eventName}
        </p>
        <p className="muted">
          {moment.city}, {formatDate(moment.date)} · {FORMAT_LABEL[moment.format]}
        </p>
      </div>

      <div className="ticket__perf" aria-hidden />

      {budgetEur !== undefined && (
        <div className="ticket__summary">
          <BudgetDial total={p.totalEur} budget={budgetEur} />
          <div>
            <p className="eyebrow">Total</p>
            <p className="ticket__big">{formatEur(p.totalEur)}</p>
            <p className="muted small">din bugetul de {formatEur(budgetEur)}</p>
          </div>
        </div>
      )}

      <dl className="ticket__lines">
        <div>
          <dt>Tarif de bază</dt>
          <dd>{formatEur(p.baseEur)}</dd>
        </div>
        <div>
          <dt>
            Drepturi, {RIGHTS_LABEL[p.rightsTier]}
            {p.rightsMultiplier !== 1 && <span className="muted"> ×{p.rightsMultiplier.toString().replace('.', ',')}</span>}
          </dt>
          <dd>{p.rightsEur ? `+${formatEur(p.rightsEur)}` : '—'}</dd>
        </div>
        <div>
          <dt>Exclusivitate pe categorie</dt>
          <dd>{p.exclusivityEur ? `+${formatEur(p.exclusivityEur)}` : '—'}</dd>
        </div>
        <div className="ticket__total">
          <dt>Total</dt>
          <dd>{formatEur(p.totalEur)}</dd>
        </div>
      </dl>

      {ev.status === 'ELIGIBLE' && (
        <p className="match">
          <CheckCircle2 aria-hidden size={18} /> Match confirmat
        </p>
      )}
      {ev.cna.inScope && (
        <p className="note">
          <Info aria-hidden size={16} /> {ev.cna.message}
        </p>
      )}
      {children}
    </article>
  )
}

export function EmptyTicket({ children }: { children: ReactNode }) {
  return (
    <article className="ticket ticket--empty" aria-label="Niciun moment ales">
      {children}
    </article>
  )
}
