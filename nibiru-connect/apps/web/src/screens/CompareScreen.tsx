import {
  ArrowRight,
  Ban,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  FileQuestion,
  Info,
  Lock,
  RotateCcw,
  ShieldAlert,
  Wallet,
  XCircle,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { RightsControl, Toggle } from '../components/controls'
import { EmptyTicket, Ticket } from '../components/Ticket'
import { profiles, rosterFor, type Role } from '../data/demo/profiles'
import { demoDataset } from '../data/demo/dataset'
import { STATUS_LABEL, formatDate } from '../engine/labels'
import { formatEur, RIGHTS_LABEL } from '../engine/pricing'
import type { Brief, Evaluation, Status, Suggestion } from '../engine/types'
import { STATUS_PRECEDENCE } from '../engine/types'
import { runWindTunnel } from '../engine/windTunnel'
import type { Language } from '../discover/model'
import { CollaborationEmail } from '../discover/CollaborationEmail'
import { demoDraft } from '../discover/collaborationDraft'
import { MatchExplanation } from '../discover/MatchExplanation'
import { explainMoment } from '../discover/explainMatch'

const STATUS_ICON: Record<Status, LucideIcon> = {
  ELIGIBLE: CheckCircle2,
  UNAVAILABLE: Ban,
  OUT_OF_RANGE: CalendarX2,
  BLOCKED_AGE: ShieldAlert,
  REJECTED_EXCLUSIVITY: Lock,
  UNCONFIRMED_RIGHTS: FileQuestion,
  OVER_BUDGET: Wallet,
}

const ORDER: Status[] = ['ELIGIBLE', ...STATUS_PRECEDENCE.slice().reverse()]
const momentOf = (id: string) => demoDataset.moments.find((m) => m.id === id)!
const talentOf = (id: string) => demoDataset.talents.find((t) => t.id === id)

interface Props {
  language?: Language
  contact: (id: string) => void
  role: Role
  brief: Brief
  onBriefChange: (b: Brief) => void
  selectedId: string | null
  onSelect: (id: string | null) => void
  onContinue: () => void
}

export function CompareScreen({ language: lang = 'ro', contact, role, brief, onBriefChange, selectedId, onSelect, onContinue }: Props) {
  const result = useMemo(() => runWindTunnel(brief, rosterFor(role)), [brief, role])
  const sorted = useMemo(
    () =>
      [...result.evaluations].sort(
        (a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || a.price.totalEur - b.price.totalEur,
      ),
    [result],
  )
  const eligible = sorted.filter((e) => e.status === 'ELIGIBLE')
  const rejected = sorted.filter((e) => e.status !== 'ELIGIBLE')
  const eligibleKey = eligible.map((e) => e.momentId).join('|')

  // Selecția rămâne doar pe un moment eligibil; altfel trecem pe primul eligibil (sau pe nimic).
  useEffect(() => {
    const ids = eligibleKey ? eligibleKey.split('|') : []
    if (selectedId && ids.includes(selectedId)) return
    onSelect(ids[0] ?? null)
  }, [eligibleKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const selectedEv = eligible.find((e) => e.momentId === selectedId)
  const set = (patch: Partial<Brief>) => onBriefChange({ ...brief, ...patch })
  // Working memory: ținem minte brief-ul cu care s-a intrat, ca scenariile să se poată anula.
  const [start] = useState(brief)
  const changed =
    start.budgetEur !== brief.budgetEur ||
    start.rights !== brief.rights ||
    start.wantsExclusivity !== brief.wantsExclusivity ||
    start.adultOnlyProduct !== brief.adultOnlyProduct

  const apply = (s: Suggestion) => {
    if (s.kind === 'raise_budget' && s.deltaEur) set({ budgetEur: brief.budgetEur + s.deltaEur })
    if (s.kind === 'lower_rights' && s.rightsTier) set({ rights: s.rightsTier })
    if (s.kind === 'drop_exclusivity') set({ wantsExclusivity: false })
  }

  return (
    <section aria-labelledby="compare-title">
      <header className="page-head">
        <h1 id="compare-title" className="page-title">
          {profiles[role].compare} {brief.brandName}
        </h1>
        <p className="page-sub">
          Schimbă bugetul sau drepturile și vezi pe loc ce rămâne valabil. Regulile decid, nu AI-ul.
        </p>
      </header>

      <div className="scenario" role="group" aria-label="Scenariu">
        <div className="field scenario__budget">
          <div className="scenario__budget-head">
            <label htmlFor="budget" className="label">
              Buget
            </label>
            <output htmlFor="budget" className="num-lg">
              {formatEur(brief.budgetEur)}
            </output>
          </div>
          <input
            id="budget"
            type="range"
            min={1000}
            max={12000}
            step={100}
            value={brief.budgetEur}
            onChange={(e) => set({ budgetEur: Number(e.target.value) })}
          />
        </div>
        <RightsControl value={brief.rights} onChange={(v) => set({ rights: v })} />
        <div className="scenario__toggles">
          <Toggle checked={brief.wantsExclusivity} onChange={(v) => set({ wantsExclusivity: v })}>
            Exclusivitate
          </Toggle>
          <Toggle checked={brief.adultOnlyProduct} onChange={(v) => set({ adultOnlyProduct: v })}>
            {['beer', 'spirits'].includes(brief.category) ? '18+ obligatoriu pentru alcool' : 'Produs 18+'}
          </Toggle>
        </div>
        {changed && (
          <div className="scenario__reset">
            <span className="hint">
              Condițiile inițiale erau {formatEur(start.budgetEur)}, {RIGHTS_LABEL[start.rights]}
              {start.wantsExclusivity ? ', cu exclusivitate' : ''}.
            </span>
            <button
              type="button"
              className="btn btn--plain"
              onClick={() =>
                set({
                  budgetEur: start.budgetEur,
                  rights: start.rights,
                  wantsExclusivity: start.wantsExclusivity,
                  adultOnlyProduct: start.adultOnlyProduct,
                })
              }
            >
              <RotateCcw aria-hidden size={18} /> Revino la brief
            </button>
          </div>
        )}
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {eligible.length ? `${eligible.length} momente confirmate` : 'Niciun pachet confirmat'}
      </p>

      <div className="board">
        <div className="stack">
          <div className="list-group">
            <h2 className="group__title" id="eligible-title">
              Oportunități eligibile <span className="count">({eligible.length})</span>
            </h2>
            {eligible.length ? (
              <ul className="list" role="radiogroup" aria-labelledby="eligible-title">
                {eligible.map((ev) => (
                  <PickRow
                    lang={lang}
                    role={role}
                    brief={brief}
                    contact={() => contact(ev.momentId)}
                    key={ev.momentId}
                    ev={ev}
                    selected={ev.momentId === selectedId}
                    onSelect={() => onSelect(ev.momentId)}
                  />
                ))}
              </ul>
            ) : (
              <p className="list list--empty muted">
                Niciun moment nu trece toate verificările cu setările de acum.
              </p>
            )}
          </div>

          <div className="list-group">
            <h2 className="group__title" id="ineligible-title">
              Oportunități neeligibile <span className="count">({rejected.length})</span>
            </h2>
            <ul className="list" aria-labelledby="ineligible-title">
              {rejected.map((ev) => (
                <RejectRow key={ev.momentId} ev={ev} />
              ))}
            </ul>
          </div>
        </div>

        <div className="board__side">
          {selectedEv ? (
            <Ticket
              moment={momentOf(selectedEv.momentId)}
              talent={talentOf(momentOf(selectedEv.momentId).talentId)}
              ev={selectedEv}
              budgetEur={brief.budgetEur}
            >
              <button type="button" className="btn btn--primary btn--block" onClick={onContinue}>
                Creează propunerea <ArrowRight aria-hidden size={20} />
              </button>
            </Ticket>
          ) : (
            <EmptyTicket>
              <p className="eyebrow">Niciun pachet confirmat</p>
              <h2 className="ticket__title">Ce ar debloca un moment</h2>
              <p className="muted">Nu promitem ce nu putem livra. Alege o variantă:</p>
              <ul className="fixes">
                {result.suggestions
                  .filter((s) => s.kind !== 'confirm_rights')
                  .slice(0, 3)
                  .map((s, i) => (
                    <li key={i}>
                      <span>{s.message}</span>
                      <button type="button" className="btn btn--secondary" onClick={() => apply(s)}>
                        Aplică
                      </button>
                    </li>
                  ))}
              </ul>
              {result.suggestions
                .filter((s) => s.kind === 'confirm_rights')
                .map((s, i) => (
                  <p key={i} className="note">
                    <Info aria-hidden size={16} /> {s.message}
                  </p>
                ))}
            </EmptyTicket>
          )}
        </div>
      </div>
    </section>
  )
}

function Meta({ ev }: { ev: Evaluation }) {
  const m = momentOf(ev.momentId)
  return (
    <span className="item__meta">
      {talentOf(m.talentId)?.name} · {m.eventName} · {formatDate(m.date)}
    </span>
  )
}

function PickRow({
  role,
  brief,
  lang,
  contact,
  ev,
  selected,
  onSelect,
}: {
  lang: Language
  role: Role
  brief: Brief
  contact: () => void
  ev: Evaluation
  selected: boolean
  onSelect: () => void
}) {
  const m = momentOf(ev.momentId)
  return (
    <li>
      <button type="button" role="radio" aria-checked={selected} className="item item--pick" onClick={onSelect}>
        <span className="radio" aria-hidden />
        <span className="item__text">
          <span className="item__title">{m.title}</span>
          <Meta ev={ev} />
          <span className="item__status item__status--ok">
            <CheckCircle2 aria-hidden size={16} /> {STATUS_LABEL.ELIGIBLE}
          </span>
        </span>
        <span className="item__price">{formatEur(ev.price.totalEur)}</span>
      </button>
      <MatchExplanation lang={lang} name={m.title} explanation={explainMoment(m, ev, brief, lang)} mode="demo" />
      <div className="synq-email-actions">
        <CollaborationEmail key={lang} lang={lang} draft={demoDraft(lang, role, brief.brandName, m, talentOf(m.talentId)?.name)} />
        <button type="button" className="btn btn--plain" onClick={contact}>Connect</button>
      </div>
    </li>
  )
}

function RejectRow({ ev }: { ev: Evaluation }) {
  const m = momentOf(ev.momentId)
  const Icon = STATUS_ICON[ev.status]
  const firstFail = ev.checks.find((c) => !c.pass)
  return (
    <li>
      <details className="item item--reject">
        <summary>
          <Icon aria-hidden size={20} className="item__icon" />
          <span className="item__text">
            <span className="item__title">{m.title}</span>
            <Meta ev={ev} />
            <span className="item__status">
              <strong>{STATUS_LABEL[ev.status]}.</strong> {firstFail?.message}
            </span>
          </span>
          <span className="item__price muted">{formatEur(ev.price.totalEur)}</span>
          <ChevronDown aria-hidden size={18} className="item__chev" />
        </summary>
        <ul className="checks" aria-label="Toate verificările">
          {ev.checks.map((c) => (
            <li key={c.rule} data-pass={c.pass}>
              {c.pass ? <CheckCircle2 aria-hidden size={16} /> : <XCircle aria-hidden size={16} />}
              <span>
                <span className="sr-only">{c.pass ? 'Trece: ' : 'Nu trece: '}</span>
                {c.message}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}
