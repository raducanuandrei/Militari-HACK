import { pick, type Language } from '../discover/model'

export function LanguageSwitch({ language, change }: { language: Language; change: (language: Language) => void }) {
  return <div className="synq-lang" role="group" aria-label={pick(language, ['Limba aplicației', 'App language'])}>
    {(['ro', 'en'] as const).map(key => <button key={key} type="button" lang={key}
      aria-pressed={language === key} onClick={() => change(key)}>{key.toUpperCase()}</button>)}
  </div>
}
