import { useState } from 'react'
import { useLocale } from '../../i18n/locale'
import { labels, locales } from './labels'

const blank = { expenses: '', margin: '', customers: '', revenue: '', emv: '' }
export type Assumptions = typeof blank & { activationCost?: string; productCost?: string }
export function useFinance(simulation: Assumptions = blank) {
  const { locale: lang } = useLocale()
  const [inputs, setInputs] = useState(simulation)
  const t = labels[lang]
  const locale = locales[lang]
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 })
  return {
    lang, locale, t, inputs, setInputs,
    money: (cents: number | null) => cents == null ? t.unknown : currency.format(cents / 100),
    roi: (value: number | null) => value == null ? t.unknown : percent.format(value),
  }
}
export type Finance = ReturnType<typeof useFinance>
