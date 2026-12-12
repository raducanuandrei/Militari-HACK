import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocaleProvider, useLocale } from './locale'
import { localeKey, readLocale, storeLocale } from './localeState'
import { LanguageSwitch } from './LanguageSwitch'

function Panel() {
  const { locale, setLocale, t } = useLocale()
  return <section>
    <h1>{t('Parteneri', 'Partners')}</h1>
    <LanguageSwitch locale={locale} onChange={setLocale}/>
  </section>
}

function browser(url: string, saved?: string) {
  const history = { state: { selected: 'artist' }, replaceState: vi.fn() }
  const localStorage = { getItem: vi.fn(() => saved), setItem: vi.fn() }
  vi.stubGlobal('window', {
    location: new URL(url),
    navigator: { languages: ['fr-FR', 'en-US'] },
    history,
    localStorage,
  })
  return { history, localStorage }
}

afterEach(() => vi.unstubAllGlobals())

describe('shared locale boundary', () => {
  it('defaults to Romanian for isolated components outside a provider', () => {
    browser('https://example.test/?lang=en', 'en')
    const html = renderToStaticMarkup(<Panel/>)
    expect(html).toContain('<h1>Parteneri</h1>')
    expect(html).toContain('Limba aplicației')
  })
  it('supports independent English rendering and a translated accessible control name', () => {
    const html = renderToStaticMarkup(<LocaleProvider initialLocale="en"><Panel/></LocaleProvider>)
    expect(html).toContain('<h1>Partners</h1>')
    expect(html).toContain('App language')
    expect(html).not.toContain('Limba aplicației')
  })
  it('reads link, storage and supported browser languages without saving an implicit choice', () => {
    const { localStorage } = browser('https://example.test/?lang=en', 'ro')
    expect(readLocale()).toBe('en')
    expect(localStorage.setItem).not.toHaveBeenCalled()
    expect(localStorage.getItem).toHaveBeenCalledWith(localeKey)
    browser('https://example.test/?lang=invalid', 'ro')
    expect(readLocale()).toBe('ro')
    browser('https://example.test/', 'invalid')
    expect(readLocale()).toBe('en')
  })
  it('changes only the existing lang parameter, preserving route, query data and history state', () => {
    for (const route of ['#discover', '#offer=abc%2F123', '#manage=abc-123']) {
      const { history, localStorage } = browser('https://example.test/app/?v=123&lang=ro' + route)
      storeLocale('en')
      expect(localStorage.setItem.mock.calls).toEqual([[localeKey, 'en']])
      expect(history.replaceState).toHaveBeenCalledExactlyOnceWith(history.state, '',
        new URL('https://example.test/app/?v=123&lang=en' + route))
    }
  })
  it('does not add query parameters to regular links or accept arbitrary locale values', () => {
    const { history, localStorage } = browser('https://example.test/app/#profile')
    storeLocale('ro')
    storeLocale('bad' as 'ro')
    expect(localStorage.setItem.mock.calls).toEqual([[localeKey, 'ro']])
    expect(history.replaceState).not.toHaveBeenCalled()
  })
  it('keeps the UI usable when storage or history access is blocked', () => {
    const { history, localStorage } = browser('https://example.test/?lang=ro')
    function blocked(): never { throw new Error('blocked') }
    localStorage.getItem.mockImplementation(blocked)
    localStorage.setItem.mockImplementation(blocked)
    history.replaceState.mockImplementation(blocked)
    expect(readLocale()).toBe('ro')
    expect(() => storeLocale('en')).not.toThrow()
  })
})
