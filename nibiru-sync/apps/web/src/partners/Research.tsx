import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronRight, Globe } from 'lucide-react'
import { briefPayload, secureUrl } from './discoveryModel'
import type { Brief } from './discoveryModel'

type ResearchData = { answer: string; sources: { url: string; title: string }[]; suggestions: DocumentFragment }
const tags = new Set('style div span a svg path g circle rect'.split(' '))
const attrs = new Set('class style dir role aria-label aria-hidden tabindex title xmlns focusable width height viewbox preserveaspectratio fill fill-rule clip-rule d transform x y cx cy r rx ry stroke stroke-width stroke-linecap stroke-linejoin opacity href target rel'.split(' '))

// Validate inert nodes before moving them, never reparse or inject the result in
// the app. A provider template change must fail closed for the whole answer.
function checkedSuggestions(html: unknown) {
  if (typeof html !== 'string' || !html.trim() || html.length > 100_000) throw new Error()
  const template = document.createElement('template')
  template.innerHTML = html
  const root = template.content
  if (!root.querySelector('a[href]')) throw new Error()
  for (const element of root.querySelectorAll('*')) {
    if (!tags.has(element.localName)) throw new Error()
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

export function Research({ brief, partnerName }: { brief: Brief; partnerName?: string }) {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ResearchData>()
  const [notice, setNotice] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  async function search() {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 45000)
    setPending(true)
    setNotice('')
    try {
      const response = await fetch('/api/v1/partners/research', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...briefPayload(brief), partnerName, webResearch: true }),
        cache: 'no-store', signal: controller.signal,
      })
      if (!response.ok) {
        const message = response.status === 401 || response.status === 403 ? 'Ai nevoie de un cont autorizat pentru căutarea web.'
          : response.status === 429 ? 'Limita de căutări web a fost atinsă.'
          : response.status === 503 ? 'Căutarea Gemini nu este activă pentru această sesiune.'
          : 'Nu am primit un rezultat web cu surse verificabile.'
        setNotice(message + ' Catalogul rămâne disponibil.')
        return
      }
      setResult(asResearch(await response.json()))
    } catch {
      setNotice('Nu putem afișa în siguranță rezultatul web acum. Catalogul rămâne disponibil.')
    } finally {
      clearTimeout(timeout)
      request.current = null
      setPending(false)
    }
  }

  return <details className="nb-research">
    <summary><Globe size={18} aria-hidden="true" />Caută pe web cu Gemini<ChevronRight size={17} aria-hidden="true" /></summary>
    {result ? <GoogleResult result={result} /> : <>
      <p className="nb-small">Opțional, pentru profesioniști 18+. Prin apăsare soliciți o căutare separată, care poate genera costuri API. Google poate păstra datele căutării 30 de zile.</p>
      <p className="nb-small">Folosim doar tipul partenerului, nișa, obiectivul, genul și orașul recunoscute{partnerName ? `, plus numele ${partnerName}` : ''}. Rezultatul nu schimbă scorurile din catalog.</p>
      <button className="nb-button" type="button" disabled={pending} onClick={search}>{pending ? 'Căutăm…' : 'Pornește căutarea web'}</button>
      {notice && <p className="nb-small" role="status">{notice}</p>}
    </>}
  </details>
}
