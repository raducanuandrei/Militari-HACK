import { useLocale } from '../i18n/locale'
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

const failures = {
  auth: ['Ai nevoie de un cont autorizat pentru căutarea web.', 'An authorized account is required for web search.'],
  quota: ['Limita de căutări web a fost atinsă.', 'The web search limit has been reached.'],
  unavailable: ['Căutarea Gemini nu este activă pentru această sesiune.', 'Gemini search is unavailable in this session.'],
  missing: ['Nu am primit un rezultat web cu surse verificabile.', 'No web results with verifiable sources were returned.'],
  invalid: ['Nu putem afișa în siguranță rezultatul web acum.', 'We can’t safely display the web result right now.'],
} as const

export function useResearch() {
  const { t } = useLocale()
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<ResearchData>()
  const [failure, setFailure] = useState<keyof typeof failures>()
  const notice = failure ? t(failures[failure][0], failures[failure][1])
    + t(' Celelalte rezultate nu se schimbă.', ' Other results remain unchanged.') : ''
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  function reset() {
    request.current?.abort()
    request.current = null
    setPending(false)
    setResult(undefined)
    setFailure(undefined)
  }
  async function search(brief: Brief, partnerName?: string, market: LiveMarket = defaultLiveMarket) {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 45000)
    setPending(true)
    setResult(undefined)
    setFailure(undefined)
    try {
      const response = await fetch('/api/v1/partners/research', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...livePayload(brief, market), partnerName }),
        cache: 'no-store', signal: controller.signal,
      })
      if (request.current !== controller) return
      if (!response.ok) {
        setFailure(response.status === 401 || response.status === 403 ? 'auth'
          : response.status === 429 ? 'quota' : response.status === 503 ? 'unavailable' : 'missing')
        return
      }
      const data = asResearch(await response.json())
      if (request.current === controller) setResult(data)
    } catch {
      if (request.current === controller) setFailure('invalid')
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
