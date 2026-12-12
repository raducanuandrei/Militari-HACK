import { useEffect, useState } from 'react'
import type { Language } from '../discover/model'

export function useLanguage() {
  const [language, setLanguage] = useState<Language>(() => {
    try { return localStorage.getItem('synq:language') === 'en' ? 'en' : 'ro' }
    catch { return 'ro' }
  })
  useEffect(() => {
    document.documentElement.lang = language
    try { localStorage.setItem('synq:language', language) } catch { /* Storage is optional. */ }
  }, [language])
  return [language, setLanguage] as const
}
