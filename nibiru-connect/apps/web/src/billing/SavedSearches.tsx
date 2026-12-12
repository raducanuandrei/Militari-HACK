import { useEffect, useState } from 'react'
import { Bookmark, Plus, Trash2 } from 'lucide-react'
import { pick, type Language } from '../discover/model'
import { PreferenceEditor } from '../personalization/PreferenceEditor'
import { PreferenceSummary } from '../personalization/PreferenceFields'
import type { Preferences } from '../personalization/model'
import { billingRequest, BillingError, type Preset, type PresetList } from './api'
import './billing.css'

export function SavedSearches({ language, preferences, apply, goToBilling }: {
  language: Language
  preferences: Preferences | null
  apply: (preset: Preset) => void
  goToBilling: () => void
}) {
  const [data, setData] = useState<PresetList>()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [deleting, setDeleting] = useState<string>()
  const t = (ro: string, en: string) => pick(language, [ro, en])

  useEffect(() => {
    const controller = new AbortController()
    void billingRequest<PresetList>('/presets', undefined, controller.signal).then(rows => {
      if (!controller.signal.aborted) setData(rows)
    }).catch(() => {
      if (!controller.signal.aborted) setError('load')
    })
    return () => controller.abort()
  }, [])

  if (!data?.enabled && !error) return null

  async function save(next: Preferences | null) {
    if (!name.trim() || !next) throw new Error('incomplete')
    setError('')
    try {
      const added = await billingRequest<Preset>('/presets', { name: name.trim(), preferences: next })
      setData(previous => previous && { ...previous, items: [added, ...previous.items.filter(item => item.id !== added.id)] })
      setEditing(false); setName('')
    } catch (failure) {
      if (failure instanceof BillingError && failure.code === 'saved_search_limit') setError('limit')
      else if (failure instanceof BillingError && failure.code === 'pro_required') setData(previous => previous && { ...previous, pro: false, items: [] })
      throw failure
    }
  }

  async function remove(id: string) {
    setError(''); setDeleting(id)
    try {
      await billingRequest('/presets/delete', { id })
      setData(previous => previous && { ...previous, items: previous.items.filter(item => item.id !== id) })
    } catch { setError('delete') }
    finally { setDeleting(undefined) }
  }

  return <section className="sd sd-panel synq-saved-searches" aria-labelledby="synq-saved-searches-heading">
    <div className="synq-saved-heading">
      <h2 id="synq-saved-searches-heading"><Bookmark size={18} aria-hidden />{t('Căutări salvate', 'Saved searches')}</h2>
      {data?.pro ? <span>{data.items.length} / {data.limit}</span> : <button className="sd-action" type="button" onClick={goToBilling}>{t('Vezi SYNQ Pro', 'See SYNQ Pro')}</button>}
    </div>
    {data?.pro && <>
      {data.items.map(preset => <article key={preset.id} className="synq-saved-search">
        <div><h3>{preset.name}</h3><PreferenceSummary language={language} preferences={preset.preferences} /></div>
        <div className="synq-billing-actions">
          <button type="button" className="sd-action" onClick={() => apply(preset)}>{t('Aplică filtrele', 'Apply filters')}</button>
          <button type="button" className="sd-action" disabled={Boolean(deleting)} aria-label={(t('Șterge ', 'Delete ')) + preset.name}
            onClick={() => void remove(preset.id)}><Trash2 size={16} aria-hidden /></button>
        </div>
      </article>)}
      {editing ? <div className="sd-stack synq-preset-editor">
        <label>{t('Numele căutării', 'Search name')}<input maxLength={60} value={name} onChange={event => setName(event.target.value)} /></label>
        <PreferenceEditor language={language} initial={preferences} save={save} cancel={() => { setEditing(false); setName('') }}
          allowClear={false} submitDisabled={!name.trim()} submitLabel={t('Salvează căutarea', 'Save search')} />
      </div> : <button type="button" className="sd-action" onClick={() => setEditing(true)} disabled={data.items.length >= data.limit}>
        <Plus size={16} aria-hidden />{t('Adaugă o căutare', 'Add a search')}
      </button>}
    </>}
    {error && <p role="alert">{error === 'limit' ? t('Ai atins limita de căutări salvate.', 'You reached the saved search limit.')
      : error === 'delete' ? t('Nu am putut șterge căutarea.', 'We couldn’t delete the saved search.')
        : t('Nu am putut încărca aceste căutări.', 'We couldn’t load your saved searches.')}</p>}
  </section>
}
