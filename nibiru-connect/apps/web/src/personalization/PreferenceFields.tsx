import { ArrowRight, Building2, Check, Music2, ShieldCheck, Tent, Video } from 'lucide-react'
import { categories, pick, type Language } from '../discover/model'
import { accountRoles, categoryLabel, cityLimit, destination, objectives, objectivesFor, targetKeys, targetLabels } from './model'
import type { AccountRole, Objective, Preferences, Target } from './model'
import './personalization.css'

const roleIcons = { brand: Building2, artist: Music2, creator: Video, festival: Tent }
export function RoleChoices({ language, value, change, advance = false, partner = false }: {
  language: Language; value: AccountRole | ''; change: (role: AccountRole) => void; advance?: boolean; partner?: boolean
}) {
  const label = partner ? pick(language, ['Rolul partenerului', 'Partner role']) : pick(language, ['Rolul tău', 'Your role'])
  const names = partner ? targetLabels : accountRoles
  return <div className="synq-choice-grid" role="group" aria-label={label}>
    {targetKeys.map(role => {
      const Icon = roleIcons[role]
      return <button key={role} type="button" className="synq-choice" aria-pressed={value === role} onClick={() => change(role)}>
        <Icon size={20} aria-hidden />{pick(language, names[role])}
        {value === role ? <Check className="synq-choice-check" size={16} aria-hidden />
          : advance && <ArrowRight className="synq-choice-check" size={16} aria-hidden />}
      </button>
    })}
  </div>
}

export function PartnerChoices({ language, value, change, showLabel = false }: {
  language: Language; value: Target | ''; change: (role: Target) => void; showLabel?: boolean
}) {
  return <>
    {showLabel && <span className="synq-pref-label">{pick(language, ['Rolul partenerului', 'Partner role'])}</span>}
    <RoleChoices partner language={language} value={value} change={change} />
  </>
}

export function ObjectiveChoices({ language, role, target, value, change }: {
  language: Language; role: AccountRole; target: Target | ''; value: Objective | ''; change: (intent: Objective) => void
}) {
  if (!target) return null
  return <div className="synq-objectives" role="group" aria-label={pick(language, ['Obiectivul tău', 'Your goal'])}>
    <span className="synq-pref-label">{pick(language, ['Ce vrei să obții?', 'What do you want to achieve?'])}</span>
    {objectivesFor(role, target).map(intent =>
      <button key={intent} type="button" className="synq-choice" aria-pressed={value === intent}
        onClick={() => change(intent)}>{pick(language, objectives[intent].label)}
        {value === intent && <Check className="synq-choice-check" size={16} aria-hidden />}
      </button>
    )}
  </div>
}

export function OptionalFilters({ language, category, city, changeCategory, changeCity }: {
  language: Language; category: string; city: string; changeCategory: (category: string) => void; changeCity: (city: string) => void
}) {
  return <div className="synq-optional">
    <fieldset>
      <legend>{pick(language, ['Nișă (opțional)', 'Industry (optional)'])}</legend>
      <div className="synq-chips">
        {categories.map(pair => <button key={pair[0]} type="button" className="synq-choice" aria-pressed={pair[0] === category}
          onClick={() => changeCategory(pair[0] === category ? '' : pair[0])}>{pick(language, pair)}</button>)}
      </div>
    </fieldset>
    <label>{pick(language, ['Oraș preferat (opțional)', 'Preferred city (optional)'])}
      <input maxLength={cityLimit} value={city} placeholder={pick(language, ['Ex. București', 'E.g. Bucharest'])}
        onChange={event => changeCity(event.target.value)} />
    </label>
  </div>
}

export function PreferenceSummary({ language, preferences }: { language: Language; preferences: Preferences }) {
  const objective = objectives[preferences.intent]
  return <div className="synq-pref-summary">
    <strong>{pick(language, objective.label)}</strong>
    <ul className="synq-chips">
      {[pick(language, targetLabels[objective.target]), categoryLabel(language, preferences.category), preferences.city]
        .filter(Boolean).map((text, index) => <li key={index}>{text}</li>)}
    </ul>
  </div>
}

export function LandingSummary({ language, preferences }: { language: Language; preferences: Preferences }) {
  return <div className="synq-landing-summary">
    <p>{pick(language, ['Vei intra în', 'You’ll open'])} <strong>{pick(language, destination(preferences))}</strong></p>
    <PreferenceSummary language={language} preferences={preferences} />
    <p className="synq-brief-private"><ShieldCheck size={17} aria-hidden />
      {pick(language, ['Aceste preferințe sunt private. Tu alegi separat ce publici în profil.', 'These preferences are private. You choose separately what to publish on your profile.'])}
    </p>
  </div>
}
