import { useLayoutEffect, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { ArrowDown, Search } from 'lucide-react'
import { pick, type Language, type Pair } from '../discover/model'
import type { Target } from './model'

const prompts = {
  brand: ['Caută branduri în catalog', 'Find brands in the catalog'],
  artist: ['Caută artiști în catalog', 'Find artists in the catalog'],
  creator: ['Caută creatori în catalog', 'Find creators in the catalog'],
  festival: ['Caută festivaluri în catalog', 'Find festivals in the catalog'],
} satisfies Record<Target, Pair>

// Render beside the brief, but let the active form own the request, filters and results.
// No second copy of search state, synthetic clicks or implicit live searches.
export function CatalogShortcut({ outlet, target, language, results, submitted, pending = false, start }: {
  outlet: HTMLElement; target: Target; language: Language; results: RefObject<HTMLElement | null>
  submitted: boolean; pending?: boolean; start: () => void
}) {
  useLayoutEffect(() => {
    // At narrow widths the initial loading panel may have been too short to scroll into view.
    if (submitted && results.current === document.activeElement) results.current?.scrollIntoView({ block: 'start' })
  }, [submitted, results])

  function activate() {
    if (!submitted) start()
    results.current?.focus({ preventScroll: true })
    results.current?.scrollIntoView({ block: 'start' })
  }

  return createPortal(<button type="button" className="sd-action sd-primary" disabled={pending} onClick={activate}>
    {submitted ? <ArrowDown size={16} aria-hidden /> : <Search size={16} aria-hidden />}
    {pick(language, pending ? ['Se caută…', 'Searching…'] : submitted ? ['Vezi rezultatele', 'View results'] : prompts[target])}
  </button>, outlet)
}
