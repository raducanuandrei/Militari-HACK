import { ArrowRight, Info, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { extractBrief } from '../api/client'
import { RightsControl, Toggle } from '../components/controls'
import { demoBriefText } from '../data/demo/brief'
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
  extraction: BriefExtraction | null
  onExtracted: (x: BriefExtraction) => void
  brief: Brief | null
  onBriefChange: (b: Brief) => void
  onContinue: () => void
}

export function BriefScreen({ extraction, onExtracted, brief, onBriefChange, onContinue }: Props) {
  const [text, setText] = useState(demoBriefText)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const read = async () => {
    setLoading(true)
    setError(null)
    const res = await extractBrief(text)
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
  const canContinue = !!brief && brief.brandName.trim().length > 0 && brief.budgetEur > 0

  const source = (
    <div className="field">
      <label htmlFor="brief-text" className="label">
        Brief-ul brandului
      </label>
      <textarea
        id="brief-text"
        className="textarea textarea--brief"
        value={text}
        onChange={(e) => setText(e.target.value)}
        aria-describedby="brief-hint"
      />
      <span id="brief-hint" className="hint">
        Am pus un exemplu. Îl poți înlocui cu orice text primit pe e-mail.
      </span>
    </div>
  )

  return (
    <section aria-labelledby="brief-title">
      <header className="page-head">
        <h1 id="brief-title" className="page-title">
          Ce vrea brandul?
        </h1>
        <p className="page-sub">Lipește brief-ul primit. Îl citim și completăm câmpurile; tu doar verifici.</p>
      </header>

      <p role="status" aria-live="polite" className="sr-only">
        {loading ? 'Citesc brief-ul' : brief ? 'Am completat câmpurile din brief' : ''}
      </p>

      {!brief ? (
        <div className="solo">
          {source}
          <button type="button" className="btn btn--primary btn--block" onClick={read} disabled={loading || !text.trim()}>
            <Sparkles aria-hidden size={20} /> {loading ? 'Citesc brief-ul…' : 'Citește brief-ul'}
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

            <Group title="Brandul">
              <Row why={why('brandName')}>
                <label htmlFor="f-brand" className="label">
                  Nume
                </label>
                <input id="f-brand" className="input" value={brief.brandName} onChange={(e) => set('brandName', e.target.value)} />
              </Row>
              <Row why={why('category')}>
                <label htmlFor="f-cat" className="label">
                  Categorie
                </label>
                <select id="f-cat" className="input" value={brief.category} onChange={(e) => set('category', e.target.value as Category)}>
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
                  Buget maxim (€)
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
                  <input aria-label="De la" className="input" type="date" value={brief.dateFrom} onChange={(e) => set('dateFrom', e.target.value)} />
                  <span className="muted" aria-hidden>
                    –
                  </span>
                  <input aria-label="Până la" className="input" type="date" value={brief.dateTo} onChange={(e) => set('dateTo', e.target.value)} />
                </div>
              </Row>
              <Row why={why('city')}>
                <label htmlFor="f-city" className="label">
                  Oraș
                </label>
                <input id="f-city" className="input" value={brief.city ?? ''} onChange={(e) => set('city', e.target.value)} />
              </Row>
            </Group>

            <Group title="Condiții">
              <Row why={why('rights')}>
                <RightsControl value={brief.rights} onChange={(v) => set('rights', v)} />
              </Row>
              <Row why={why('wantsExclusivity')}>
                <Toggle checked={brief.wantsExclusivity} onChange={(v) => set('wantsExclusivity', v)}>
                  Exclusivitate pe categorie
                </Toggle>
              </Row>
              <Row why={why('adultOnlyProduct')}>
                <Toggle checked={brief.adultOnlyProduct} onChange={(v) => set('adultOnlyProduct', v)} hint="De exemplu alcool">
                  Produs doar pentru 18+
                </Toggle>
              </Row>
            </Group>

            <button type="button" className="btn btn--primary btn--block" onClick={onContinue} disabled={!canContinue}>
              Vezi momentele potrivite <ArrowRight aria-hidden size={20} />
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
