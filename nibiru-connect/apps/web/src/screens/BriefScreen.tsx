import { portable } from '../runtime'
import { ArrowRight, Info, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { extractBrief } from '../api/client'
import { RightsControl, Toggle } from '../components/controls'
import { profiles, type Role } from '../data/demo/profiles'
import { CATEGORY_LABEL } from '../engine/labels'
import type { Brief, BriefExtraction, Category } from '../engine/types'

const EMPTY_BRIEF: Brief = {
  brandName: '',
  category: 'functional_beverage',
  budgetEur: 5000,
  dateFrom: '2027-03-20',
  dateTo: '2027-03-22',
  city: 'București',
  adultOnlyProduct: false,
  rights: 'organic',
  wantsExclusivity: false,
}

interface Props {
  resume?: () => void
  role: Role
  text: string
  setText: (t: string) => void
  extraction: BriefExtraction | null
  onExtracted: (x: BriefExtraction) => void
  brief: Brief | null
  onBriefChange: (b: Brief) => void
  onContinue: () => void
}

export function BriefScreen({
  resume,
  role,
  text,
  setText,
  extraction,
  onExtracted,
  brief,
  onBriefChange,
  onContinue,
}: Props) {
  const config = profiles[role]
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const read = async () => {
    setLoading(true)
    setError(null)
    const res = await extractBrief(text, role)
    setLoading(false)
    if ('error' in res) {
      setError(res.error)
      onExtracted({ brief: EMPTY_BRIEF, reasons: {}, source: 'cache' })
      return
    }
    onExtracted(res)
  }

  const set = <K extends keyof Brief>(key: K, value: Brief[K]) => brief && onBriefChange({ ...brief, [key]: value })
  const why = (key: keyof Brief) => extraction?.reasons[key]
  const canContinue =
    !!brief &&
    brief.brandName.trim().length > 0 &&
    brief.budgetEur > 0 &&
    !!brief.dateFrom &&
    brief.dateTo >= brief.dateFrom

  const source = (
    <div className="field">
      <label htmlFor="brief-text" className="label">
        {config.label}
      </label>
      <textarea
        id="brief-text"
        className="textarea textarea--brief"
        disabled={loading}
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-describedby="brief-hint"
      />
      <span id="brief-hint" className="hint">
        {config.hint}
        {!portable && (
          <>
            <input
              aria-label="Importă PDF"
              type="file"
              accept=".pdf"
              disabled={loading}
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                setLoading(true)
                try {
                  const r = await fetch('/api/v1/pdf', { method: 'POST', body: file })
                  if (!r.ok) throw Error()
                  setText(await r.text())
                  setError(null)
                } catch {
                  setError('Import indisponibil. Lipește textul sau alege un PDF cu text sub 5 MB.')
                } finally {
                  setLoading(false)
                }
              }}
            />
          </>
        )}
        <button
          className="btn btn--plain"
          disabled={loading}
          onClick={() => {
            setText(config.text)
            setError(null)
          }}
        >
          Exemplu
        </button>
      </span>
    </div>
  )

  return (
    <section aria-labelledby="brief-title">
      <header className="page-head">
        <p className="kicker">
          {role} · {config.name}
        </p>
        <h1 id="brief-title" className="page-title">
          {config.title}
        </h1>
        <p className="page-sub">{config.description}</p>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Analizez textul' : brief ? 'Am completat câmpurile' : ''}
      </p>

      {!brief ? (
        <div className="solo">
          {error && <p role="alert">{error}</p>}
          {source}
          <button
            type="button"
            className="btn btn--primary btn--block"
            onClick={resume ?? read}
            disabled={loading || !text.trim()}
          >
            <Sparkles aria-hidden size={20} />{' '}
            {loading ? 'Analizez textul…' : resume ? 'Revino la condiții' : config.action}
          </button>
        </div>
      ) : (
        <div className="split">
          <aside className="split__side">
            {source}
            <button type="button" className="btn btn--plain" onClick={read} disabled={loading}>
              <Sparkles aria-hidden size={18} /> {loading ? 'Citesc…' : 'Citește din nou'}
            </button>
          </aside>

          <div className="stack">
            {error ? (
              <p className="note" role="alert">
                <Info aria-hidden size={16} /> {error}
              </p>
            ) : extraction?.source === 'cache' ? (
              <p className="note">
                <Info aria-hidden size={16} /> AI-ul e offline, așa că am completat din exemplul salvat. Verifică
                câmpurile.
              </p>
            ) : null}

            <Group title={config.partner}>
              <Row why={why('brandName')}>
                <label htmlFor="f-brand" className="label">
                  Nume
                </label>
                <input
                  id="f-brand"
                  className="input"
                  value={brief.brandName}
                  onChange={(e) => set('brandName', e.target.value)}
                />
              </Row>
              <Row why={why('category')}>
                <label htmlFor="f-cat" className="label">
                  Categorie
                </label>
                <select
                  id="f-cat"
                  className="input"
                  value={brief.category}
                  onChange={(e) => set('category', e.target.value as Category)}
                >
                  {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Row>
            </Group>

            <Group title="Buget, perioadă, loc">
              <Row why={why('budgetEur')}>
                <label htmlFor="f-budget" className="label">
                  {role === 'Brand'
                    ? 'Buget maxim (€)'
                    : role === 'Artist'
                      ? 'Bugetul partenerului (€)'
                      : 'Buget pe activare (€)'}
                </label>
                <input
                  id="f-budget"
                  className="input input--num"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  step={100}
                  value={brief.budgetEur}
                  onChange={(e) => set('budgetEur', Number(e.target.value))}
                />
              </Row>
              <Row why={why('dateFrom')}>
                <span className="label">Perioadă</span>
                <div className="pair">
                  <input
                    aria-label="De la"
                    className="input"
                    type="date"
                    value={brief.dateFrom}
                    onChange={(e) => set('dateFrom', e.target.value)}
                  />
                  <span className="muted" aria-hidden>
                    –
                  </span>
                  <input
                    aria-label="Până la"
                    className="input"
                    type="date"
                    value={brief.dateTo}
                    onChange={(e) => set('dateTo', e.target.value)}
                  />
                </div>
              </Row>
              <Row why={why('city')}>
                <label htmlFor="f-city" className="label">
                  Oraș
                </label>
                <input
                  id="f-city"
                  className="input"
                  value={brief.city ?? ''}
                  onChange={(e) => set('city', e.target.value)}
                />
              </Row>
            </Group>

            <Group title={config.terms}>
              <Row why={why('tone')}>
                <label className="label" htmlFor="tone">
                  Ton
                </label>
                <input
                  id="tone"
                  className="input"
                  value={brief.tone ?? ''}
                  onChange={(e) => set('tone', e.target.value)}
                />
              </Row>
              <Row why={why('notes')}>
                <label className="label" htmlFor="notes">
                  {config.notes}
                </label>
                <input
                  id="notes"
                  className="input"
                  value={brief.notes ?? ''}
                  onChange={(e) => set('notes', e.target.value)}
                />
              </Row>
              <Row why={why('rights')}>
                <RightsControl value={brief.rights} onChange={(v) => set('rights', v)} />
              </Row>
              <Row why={why('wantsExclusivity')}>
                <Toggle checked={brief.wantsExclusivity} onChange={(v) => set('wantsExclusivity', v)}>
                  Exclusivitate pe categorie
                </Toggle>
              </Row>
              <Row why={why('adultOnlyProduct')}>
                <Toggle
                  checked={brief.adultOnlyProduct}
                  onChange={(v) => set('adultOnlyProduct', v)}
                  hint="Pentru bere și spirtoase, regula se aplică indiferent de bifă."
                >
                  Produs doar pentru 18+
                </Toggle>
              </Row>
            </Group>

            {!canContinue && <p role="alert">Verifică numele, bugetul pozitiv și ordinea datelor.</p>}
            <button type="button" className="btn btn--primary btn--block" onClick={onContinue} disabled={!canContinue}>
              {config.next} <ArrowRight aria-hidden size={20} />
            </button>
          </div>
        </div>
      )}
    </section>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <fieldset className="group">
      <legend className="group__title">{title}</legend>
      <div className="group__body">{children}</div>
    </fieldset>
  )
}

function Row({ why, children }: { why?: string; children: ReactNode }) {
  return (
    <div className="row-field">
      {children}
      {why && <p className="why">{why}</p>}
    </div>
  )
}
