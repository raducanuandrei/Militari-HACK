import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Globe } from 'lucide-react'
import { asResearch, type ResearchData } from './researchData'
import { pick, request } from './model'
import type { Language } from './model'
export function GroundedResearch({ lang, enabled, payload }: { lang: Language; enabled: boolean; payload: Record<string, unknown> }) {
  const isProfile = typeof payload.partnerName === 'string' && payload.partnerName.trim() !== ''
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ResearchData>()
  const [failure, setFailure] = useState('')
  const controller = useRef<AbortController>(null)
  useEffect(() => () => { controller.current?.abort(); controller.current = null }, [])
  async function search() {
    if (!enabled || controller.current) return
    const signal = new AbortController()
    controller.current = signal
    const timeout = window.setTimeout(() => signal.abort(), 45000)
    setFailure(''); setPending(true); setResult(undefined)
    try {
      const { category, city, goal, targetKind, genre, genres, artistType, market, partnerName, requesterRole } = payload
      const response = asResearch(await request('research', {
        title: 'SYNQ', category, city, goal, targetKind, genre, genres, artistType, market, partnerName,
        requesterRole, language: lang, webResearch: true,
      }, signal.signal))
      if (controller.current === signal) setResult(response)
    } catch (error) {
      if (controller.current === signal) setFailure(error instanceof Error ? error.message || 'invalid' : 'invalid')
    } finally {
      clearTimeout(timeout)
      if (controller.current === signal) { controller.current = null; setPending(false) }
    }
  }
  return <section className="sd-observation sd-stack" aria-label="Gemini · Google Search" aria-busy={pending}>
    <h3><Globe size={17} aria-hidden />Gemini · Google Search</h3>
    {!enabled ? <p>{pick(lang, ['Cercetarea Google Search nu este activă pentru acest cont.', 'Google Search research is not enabled for this account.'])}</p> : <>
      <p>{pick(lang, ['Căutare separată, pentru profesioniști 18+. Poate genera costuri API. Folosește filtrele și, dacă ai ales un profil, numele din catalog. Nu trimite notițe sau date private din cont.', 'Separate search for professionals aged 18+. API charges may apply. It uses filters and the catalog name when a profile is selected. It does not send notes or private account data.'])}</p>
      <button className="sd-action" type="button" onClick={search} disabled={pending}>{pick(lang, isProfile
        ? ['Verifică acest profil prin Google Search', 'Research this profile with Google Search']
        : ['Caută parteneri prin Google Search', 'Find partners with Google Search'])}</button>
      {pending && <p role="status">{pick(lang, ['Gemini verifică surse publice…', 'Gemini is checking public sources…'])}</p>}
      {failure && <p role="alert">{failure === '429' ? pick(lang, ['Limita de cercetare a fost atinsă.', 'Research limit reached.'])
        : pick(lang, ['Nu am primit un rezultat care poate fi afișat cu sursele sale.', 'No result could be displayed with its sources.'])}</p>}
      {result && <ResearchSources result={result} />}
    </>}
  </section>
}

export function ResearchSources({ result, cards = false }: { result: ResearchData; cards?: boolean }) {
  const widget = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const host = widget.current
    if (!host || !result) return
    const scope = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    scope.replaceChildren(result.suggestions.cloneNode(true))
    return () => scope.replaceChildren()
  }, [result])
  return <div className="sd-stack sd-research-sources">
    {!cards && <p className="sd-grounded-answer">{result.answer}</p>}
    <div className="sd-suggestion-widget" ref={widget} />
    {!cards && result.sources.map((link, index) => <a className="sd-link" href={link.url} key={index} target="_blank" rel="noreferrer">{link.title}<ArrowUpRight size={14} aria-hidden /></a>)}
  </div>
}
