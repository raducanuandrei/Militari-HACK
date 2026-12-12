import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Globe } from 'lucide-react'
import { secureUrl } from './matchData'
import { pick, request } from './model'
import type { Language } from './model'
export type ResearchData = { answer: string; sources: { url: string; title: string }[]; suggestions: DocumentFragment }
const tags = new Set('style div span a svg path g circle rect title defs lineargradient stop mask polygon polyline'.split(' '))
const attrs = new Set('class style dir role aria-label aria-hidden tabindex title xmlns focusable width height viewbox preserveaspectratio fill fill-rule clip-rule d transform x y cx cy r rx ry stroke stroke-width stroke-linecap stroke-linejoin opacity href target rel id offset stop-color stop-opacity x1 x2 y1 y2 points mask-type xml:space'.split(' '))

// Validate inert nodes before moving them, never reparse or inject the result in
// the app. A provider template change must fail closed for the whole answer.
function checkedSuggestions(html: unknown) {
  if (typeof html !== 'string' || !html.trim() || html.length > 100_000) throw new Error()
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content
  if (!root.querySelector('a[href]')) throw new Error()
  for (const element of root.querySelectorAll('*')) {
    if (!tags.has(element.localName.toLowerCase())) throw new Error()
    let css = element.localName === 'style' ? element.textContent : ''
    for (const { name, value } of element.attributes) {
      if (!attrs.has(name.toLowerCase())) throw new Error()
      if (name === 'href') {
        const url = new URL(value)
        if (element.localName !== 'a' || !secureUrl(value) || !/(^|\.)google\.com$/i.test(url.hostname)) throw new Error()
      }
      if (name === 'target' && value !== '_blank' && value !== '_self') throw new Error()
      if (['style','fill','stroke'].includes(name)) css += ' ' + value
    }
    css = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\(\s*#[A-Za-z0-9_-]+\s*\)/gi, '')
    if (/\\|@(?!media\b)|:host|::slotted|\/\*|\b(?:url|(?:-webkit-)?image-set|image|expression|src|paint)\s*\(|position\s*:\s*(fixed|sticky)/i.test(css)) throw new Error()
  }
  return root
}

function asResearch(data: { answer?: unknown; sources?: unknown; suggestionsHtml?: unknown }): ResearchData {
  if (typeof data.answer !== 'string' || !data.answer.trim() || !Array.isArray(data.sources) || !data.sources.length) throw new Error()
  const sources = data.sources.map(source => {
    if (!secureUrl(source?.url) || typeof source?.title !== 'string' || !source.title.trim()) throw new Error()
    return { title: source.title, url: source.url }
  })
  return { answer: data.answer, sources, suggestions: checkedSuggestions(data.suggestionsHtml) }
}


export function GroundedResearch({ lang, enabled, payload }: { lang: Language; enabled: boolean; payload: Record<string, unknown> }) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ResearchData>()
  const [failure, setFailure] = useState('')
  const controller = useRef<AbortController>(null)
  const widget = useRef<HTMLDivElement>(null)
  useEffect(() => () => { controller.current?.abort(); controller.current = null }, [])
  useLayoutEffect(() => {
    const host = widget.current
    if (!host || !result) return
    const scope = host.shadowRoot ?? host.attachShadow({ mode: 'open' })
    scope.replaceChildren(result.suggestions.cloneNode(true))
    return () => scope.replaceChildren()
  }, [result])
  async function search() {
    if (!enabled || controller.current) return
    const signal = new AbortController()
    controller.current = signal
    const timeout = window.setTimeout(() => signal.abort(), 45000)
    setFailure(''); setPending(true); setResult(undefined)
    try {
      const response = asResearch(await request('research', { ...payload, webResearch: true }, signal.signal))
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
      <p>{pick(lang, ['Căutare separată, pentru profesioniști 18+. Poate genera costuri API. Folosește numele din catalog și filtrele, nu notițele sau profilul tău.', 'Separate search for professionals aged 18+. API charges may apply. It uses the catalog name and filters, not your notes or account profile.'])}</p>
      <button className="sd-action" type="button" onClick={search} disabled={pending}>{pick(lang, ['Verifică acest profil prin Google Search', 'Research this profile with Google Search'])}</button>
      {pending && <p role="status">{pick(lang, ['Gemini verifică surse publice…', 'Gemini is checking public sources…'])}</p>}
      {failure && <p role="alert">{failure === '429' ? pick(lang, ['Limita de cercetare a fost atinsă.', 'Research limit reached.'])
        : pick(lang, ['Nu am primit un rezultat care poate fi afișat cu sursele sale.', 'No result could be displayed with its sources.'])}</p>}
      {result && <div className="sd-stack"><p className="sd-grounded-answer">{result.answer}</p>
        <div className="sd-suggestion-widget" ref={widget} />
        {result.sources.map((link, index) => <a className="sd-link" href={link.url} key={index} target="_blank" rel="noreferrer">{link.title}<ArrowUpRight size={14} aria-hidden /></a>)}
      </div>}
    </>}
  </section>
}
