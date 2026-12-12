import { useLayoutEffect, useRef } from 'react'
import { ArrowUpRight, ChevronRight, Globe } from 'lucide-react'
import type { useResearch } from './useResearch'
import type { ResearchData } from './useResearch'

function GoogleResult({ result }: { result: ResearchData }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = ref.current!
    const shadow = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    shadow.replaceChildren(result.suggestions.cloneNode(true))
    return () => shadow.replaceChildren()
  }, [result])
  return <section className="nb-google" aria-label="Rezultat Gemini cu Google Search">
    <h3>Gemini · Google Search</h3>
    <p>{result.answer}</p>
    <div ref={ref} />
    <ol>{result.sources.map((link, index) => <li key={index}><a className="nb-site" href={link.url} target="_blank" rel="noopener noreferrer">{link.title}<ArrowUpRight size={14} aria-hidden="true" /></a></li>)}</ol>
  </section>
}

export function BatchResearch({ state }: { state: ReturnType<typeof useResearch> }) {
  if (!state.active) return null
  return <section className="nb-batch" aria-label="Cercetare web separată" aria-busy={state.pending}>
    {state.result ? <GoogleResult result={state.result} /> : <p className="nb-small" role="status">
      <Globe size={17} aria-hidden="true" /> {state.pending ? 'Gemini caută pe web. Între timp, poți verifica propunerile din catalog.' : state.notice}
    </p>}
  </section>
}

export function Research({ onStart }: { onStart: () => void }) {
  return <details className="nb-research">
    <summary><Globe size={18} aria-hidden="true" />Caută pe web cu Gemini<ChevronRight size={17} aria-hidden="true" /></summary>
    <p className="nb-small">Opțional, pentru profesioniști 18+. Prin apăsare soliciți o căutare separată, care poate genera costuri API. Google poate păstra datele căutării 30 de zile.</p>
    <p className="nb-small">Folosim doar tipul partenerului, nișa, obiectivul, genurile și orașul recunoscute. Rezultatul nu schimbă scorurile din catalog.</p>
    <button className="nb-button" type="button" onClick={onStart}>Pornește căutarea web</button>
  </details>
}
