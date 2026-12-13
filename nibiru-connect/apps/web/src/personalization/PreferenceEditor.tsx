import { useState } from 'react'
import { pick, type Language } from '../discover/model'
import { ObjectiveChoices, OptionalFilters, PartnerChoices, RoleChoices } from './PreferenceFields'
import { objectives, type AccountRole, type Objective, type Preferences, type Target } from './model'

export function PreferenceEditor({ language, initial, save, cancel, allowClear = true, submitDisabled = false, submitLabel }: {
  language: Language
  initial: Preferences | null
  save: (preferences: Preferences | null) => Promise<void>
  cancel: () => void
  allowClear?: boolean
  submitDisabled?: boolean
  submitLabel?: string
}) {
  const [role, setRole] = useState<AccountRole | ''>(initial?.role ?? '')
  const [target, setTarget] = useState<Target | ''>(initial ? objectives[initial.intent].target : '')
  const [intent, setIntent] = useState<Objective | ''>(initial?.intent ?? '')
  const [category, setCategory] = useState(initial?.category ?? '')
  const [city, setCity] = useState(initial?.city ?? '')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  async function submit(value: Preferences | null) {
    setBusy(true); setFailed(false)
    try { await save(value) }
    catch { setFailed(true) }
    finally { setBusy(false) }
  }

  return <form className="sd-stack synq-pref-editor" onSubmit={event => {
    event.preventDefault()
    if (!busy && !submitDisabled && role && intent) void submit({ role, intent, category, city: city.trim() })
  }}>
    <RoleChoices language={language} value={role} change={next => {
      if (next !== role) { setRole(next); setTarget(''); setIntent('') }
    }} />
    {role && <PartnerChoices language={language} value={target} showLabel change={next => {
      if (next !== target) { setTarget(next); setIntent('') }
    }} />}
    {role && <ObjectiveChoices language={language} role={role} target={target} value={intent} change={setIntent} />}
    {role && <OptionalFilters language={language} category={category} city={city}
      changeCategory={setCategory} changeCity={setCity} />}
    <div className="synq-pref-actions">
      <button type="submit" className="sd-action sd-primary" disabled={busy || submitDisabled || !role || !intent}>
        {busy ? pick(language, ['Se salvează…', 'Saving…']) : (submitLabel ?? pick(language, ['Salvează ca punct de plecare', 'Save as starting point']))}
      </button>
      {allowClear && initial && <button type="button" className="sd-action" onClick={() => void submit(null)} disabled={busy}>
        {pick(language, ['Șterge preferințele', 'Clear preferences'])}
      </button>}
      <button type="button" className="sd-action" onClick={cancel} disabled={busy}>{pick(language, ['Renunță', 'Cancel'])}</button>
    </div>
    {failed && <p role="alert">{pick(language, ['Preferințele nu s-au salvat. Încearcă din nou.', 'We couldn’t save your preferences. Try again.'])}</p>}
  </form>
}

export function SaveFilterDefaults({ language, initial, category, city, save }: {
  language: Language; initial: Preferences; category: string; city: string; save: (value: Preferences) => Promise<void>
}) {
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const updated = category !== initial.category || city.trim() !== initial.city
  if (!updated && state !== 'saved') return null

  async function submit() {
    setState('saving')
    try { await save({ ...initial, category, city: city.trim() }); setState('saved') }
    catch { setState('failed') }
  }

  return <>
    {updated && <button type="button" className="sd-action" disabled={state === 'saving'} onClick={() => void submit()}>
      {pick(language, ['Salvează nișa și orașul', 'Save industry and city'])}
    </button>}
    {state === 'saved' && !updated && <p role="status">{pick(language, ['Filtre salvate.', 'Filters saved.'])}</p>}
    {state === 'failed' && <p role="alert">{pick(language, ['Filtrele nu s-au salvat.', 'We couldn’t save your filters.'])}</p>}
  </>
}
