import { createContext, useContext } from 'react'
import { resolveLanguage } from './messages'
import type { Locale } from './messages'

export type { Locale }
export const localeKey = 'nibiru.ui.locale'

export type LocaleState = {
  locale: Locale
  setLocale: (locale: Locale) => void
  t: (ro: string, en: string) => string
}

export const LocaleContext = createContext<LocaleState>({
  locale: 'ro',
  setLocale: () => {},
  t: ro => ro,
})

export function useLocale() {
  return useContext(LocaleContext)
}

export function readLocale(): Locale {
  if (typeof window === 'undefined') return 'ro'
  const requested = new URLSearchParams(window.location.search).get('lang')
  let saved: string | null = null
  try {
    saved = window.localStorage.getItem(localeKey)
  } catch {
    // A blocked storage area should not prevent using the UI.
  }
  return resolveLanguage(requested, saved, [...(window.navigator.languages ?? [window.navigator.language])])
}

export function storeLocale(next: Locale) {
  if (typeof window === 'undefined' || (next !== 'ro' && next !== 'en')) return
  try {
    window.localStorage.setItem(localeKey, next)
  } catch {
    // Keep in-memory selection for this visit.
  }
  const link = new URL(window.location.href)
  if (link.searchParams.has('lang')) {
    link.searchParams.set('lang', next)
    try {
      window.history.replaceState(window.history.state, '', link)
    } catch {
      // Some embedded browsers disallow history changes.
    }
  }
}
