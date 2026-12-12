import { useLocale } from '../i18n/locale'
import { useLayoutEffect, useRef } from 'react'
import { ArrowUpRight, ChevronRight, Globe } from 'lucide-react'
import type { useResearch } from './useResearch'
import type { ResearchData } from './useResearch'

function GoogleResult({ result }: { result: ResearchData }) {
  const { t } = useLocale()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = ref.current!
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    shadow.replaceChildren(result.suggestions.cloneNode(true))
    return () => shadow.replaceChildren()
  }, [result])
  return <section className="nb-google" aria-label={t('Rezultat Gemini cu Google Search', 'Gemini result with Google Search')}>
    <h3>Gemini · Google Search</h3>
    <p>{result.answer}</p>
    <div ref={ref} />
    <ol>{result.sources.map((link, index) => <li key={index}><a className="nb-site" href={link.url} target="_blank" rel="noopener noreferrer">{link.title}<ArrowUpRight size={14} aria-hidden="true" /></a></li>)}</ol>
  </section>
}

export function BatchResearch({ state }: { state: ReturnType<typeof useResearch> }) {
  const { t } = useLocale()
  if (!state.active) return null
  return <section className="nb-batch" aria-label={t('Cercetare web separată', 'Separate web research')} aria-busy={state.pending}>
    {state.result ? <GoogleResult result={state.result} /> : <p className="nb-small" role="status">
      <Globe size={17} aria-hidden="true" /> {state.pending ? t('Gemini verifică sursele publice prin Google Search.', 'Gemini is checking public sources with Google Search.') : state.notice}
    </p>}
  </section>
}

export function Research({ onStart }: { onStart: () => void }) {
  const { t } = useLocale()
  return <details className="nb-research">
    <summary><Globe size={18} aria-hidden="true" />{t('Caută pe web cu Gemini', 'Search the web with Gemini')}<ChevronRight size={17} aria-hidden="true" /></summary>
    <p className="nb-small">{t('Opțional, pentru profesioniști 18+. Prin apăsare soliciți o căutare separată, care poate genera costuri API. Google poate păstra datele căutării 30 de zile.', 'Optional, for professionals aged 18+. Starting a separate search may incur API charges. Google may retain search data for 30 days.')}</p>
    <p className="nb-small">{t('Căutăm după piață, tipul partenerului, nișă, obiectiv, preferințe și oraș. Raportul apare separat, fără să schimbe selecția de pe carduri.', 'We search by market, partner type, niche, goal, preferences and city. The report appears separately and does not change your selection.')}</p>
    <button className="nb-button" type="button" onClick={onStart}>{t('Pornește căutarea web', 'Start web search')}</button>
  </details>
}
