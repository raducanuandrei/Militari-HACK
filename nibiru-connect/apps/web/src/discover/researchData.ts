import { secureUrl } from './matchData'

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

export type ResearchPayload = { answer?: unknown; sources?: unknown; suggestionsHtml?: unknown; cards?: unknown }
export function asResearch(data: ResearchPayload, engine: 'google' | 'qys' = 'google'): ResearchData {
  // QYS analyses a fixed source set; it has neither a provider widget nor
  // free-form output. Never accept HTML here or relax Google validation.
  if (engine === 'qys' && (data.suggestionsHtml !== '' || !Array.isArray(data.cards))) throw new Error()
  const empty = Array.isArray(data.cards) && data.cards.length === 0
  if (typeof data.answer !== 'string' || !data.answer.trim() || !Array.isArray(data.sources) || (!empty && !data.sources.length)) throw new Error()
  const sources = data.sources.map(source => {
    if (!secureUrl(source?.url) || typeof source?.title !== 'string' || !source.title.trim()) throw new Error()
    return { title: source.title, url: source.url }
  })
  return { answer: data.answer, sources, suggestions: engine === 'qys' ? document.createDocumentFragment() : checkedSuggestions(data.suggestionsHtml) }
}
