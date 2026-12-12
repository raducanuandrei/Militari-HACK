import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { LocaleContext, readLocale, storeLocale, type Locale, type LocaleState } from './localeState'

/**
 * Mounted once above the app so every screen shares a single choice.
 * Never key children by locale: a language change must not recreate forms.
 */
export function LocaleProvider({ children, initialLocale }: { children: ReactNode; initialLocale?: Locale }) {
  const [locale, setCurrent] = useState<Locale>(() => initialLocale ?? readLocale())
  const setLocale = useCallback((next: Locale) => {
    if (next !== 'ro' && next !== 'en') return
    storeLocale(next)
    setCurrent(next)
  }, [])
  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])
  const value = useMemo<LocaleState>(() => ({
    locale,
    setLocale,
    t: (ro, en) => locale === 'en' ? en : ro,
  }), [locale, setLocale])
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}
