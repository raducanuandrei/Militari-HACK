import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { LanguageSwitch } from './LanguageSwitch'

it('shows both language choices with exactly one selected', () => {
  for (const locale of ['ro', 'en'] as const) {
    const html = renderToStaticMarkup(<LanguageSwitch locale={locale} onChange={() => {}} />)
    expect(html).toContain('Română (RO)')
    expect(html).toContain('English (EN)')
    expect(html).toContain(`data-language="${locale}"`)
    expect((html.match(/ checked=""/g) ?? []).length).toBe(1)
    expect(html).toMatch(new RegExp(`<input[^>]*checked=""[^>]*value="${locale}"|<input[^>]*value="${locale}"[^>]*checked=""`))
  }
})
