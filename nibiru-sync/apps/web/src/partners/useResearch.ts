import { useEffect, useRef, useState } from 'react'
import { defaultLiveMarket, livePayload, secureUrl } from './discoveryModel'
import type { Brief, LiveMarket } from './discoveryModel'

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

export function useResearch() {
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ResearchData>()
  const [notice, setNotice] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  function reset() {
    request.current?.abort()
    request.current = null
    setPending(false)
    setResult(undefined)
    setNotice('')
  }
  async function search(brief: Brief, partnerName?: string, market: LiveMarket = defaultLiveMarket) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 45000)
    setPending(true)
    setResult(undefined)
    setNotice('')
    try {
      const response = await fetch('/api/v1/partners/research', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...livePayload(brief, market), partnerName }),
        cache: 'no-store', signal: controller.signal,
      })
      if (request.current !== controller) return
      if (!response.ok) {
        const message = response.status === 401 || response.status === 403 ? 'Ai nevoie de un cont autorizat pentru căutarea web.'
          : response.status === 429 ? 'Limita de căutări web a fost atinsă.'
          : response.status === 503 ? 'Căutarea Gemini nu este activă pentru această sesiune.'
          : 'Nu am primit un rezultat web cu surse verificabile.'
        setNotice(message + ' Celelalte rezultate nu se schimbă.')
        return
      }
      const data = asResearch(await response.json())
      if (request.current === controller) setResult(data)
    } catch {
      if (request.current === controller) setNotice('Nu putem afișa în siguranță rezultatul web acum. Celelalte rezultate nu se schimbă.')
    } finally {
      clearTimeout(timeout)
      if (request.current === controller) {
        request.current = null
        setPending(false)
      }
    }
  }
  return { pending, notice, result, reset, search, active: Boolean(pending || notice || result) }
}
