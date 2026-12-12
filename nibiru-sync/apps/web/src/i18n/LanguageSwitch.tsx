import { useId } from 'react'
import { text } from './messages'
import type { Locale } from './messages'
import './languageSwitch.css'

/** One iOS-style two-value control; native radios correctly announce the set and selection. */
export function LanguageSwitch({ locale, onChange }: { locale: Locale; onChange: (locale: Locale) => void }) {
  const name = useId()
  return <fieldset className="nb-language-switch">
    <legend className="nb-language-sr">{text(locale, 'nav.language')}</legend>
    <div className="nb-language-track" data-language={locale}>
      <span className="nb-language-handle" aria-hidden="true" />
      {(['ro', 'en'] as const).map(value => <label key={value} className="nb-language-choice">
        <input type="radio" name={name} value={value} checked={value === locale}
          onChange={event => {
            if (value === locale) return
            onChange(value)
            if (event.isTrusted && typeof navigator !== 'undefined') {
              try { navigator.vibrate?.(8) } catch { /* Optional tactile feedback only. */ }
            }
          }} className="nb-language-sr"
          aria-label={value === 'ro' ? 'Română (RO)' : 'English (EN)'} lang={value} />
        <span aria-hidden="true">{value.toUpperCase()}</span>
      </label>)}
    </div>
  </fieldset>
}
