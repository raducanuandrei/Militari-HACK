import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, CircleCheck, CircleHelp } from 'lucide-react'
import { buildArtistResearch, type ArtistResearchBrief } from './artistResearch'
import { catalogDisplay, displayCredit } from './catalogDisplay'
import { explainPartner } from './explainMatch'
import type { MatchFilters } from './catalogAngles'
import type { Partner } from './matchData'
import { feeLabel, pick as t, roles, type Language } from './model'
import { PartnerRoute, routeHint } from './PartnerRoute'
import { PracticeAction } from './DemoMember'
import type { PracticeIdentity } from './practicePartners'
import './matchCarousel.css'

type Props = {
  rows: Partner[]
  selected: Partner
  lang: Language
  brief: ArtistResearchBrief
  filters: MatchFilters
  onPractice: (demo: PracticeIdentity) => void
  onSelect: (id: string) => void
  onReport: (source: HTMLElement) => void
  compare: ReactNode
}

function Portrait({ partner }: { partner: Partner }) {
  const [failed, setFailed] = useState('')
  const image = partner.portrait
  return image && failed !== image.url ?
    <img className={image.logo ? 'sd-slide-logo' : ''} src={image.url} alt="" draggable={false}
      referrerPolicy="no-referrer" onError={() => setFailed(image.url)} /> :
    <span className="sd-slide-initials" aria-hidden>{partner.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</span>
}

export function MatchCarousel({ rows, selected, lang, filters, brief, onSelect, onReport, compare, onPractice }: Props) {
  const index = rows.indexOf(selected)
  const row = catalogDisplay(selected, lang, filters)
  const route = row.demo ? 'sandbox' : 'external'
  const tracker = useRef<{ id: number; x: number; y: number } | null>(null)
  const suppressClick = useRef(false)
  const research = !row.demo && !row.grounded && brief.targetRole === 'artist' ? buildArtistResearch(selected, brief, lang) : null
  const pro = row.grounded ? row.pros[0] || t(lang, ['Nu avem încă un avantaj documentat pentru acest obiectiv.', 'No documented strength for this goal yet.'])
    : research?.interpretation || (row.demo ? row.pros[0] || row.rationale : explainPartner(row, filters, lang).summary)
  const con = research?.tradeOff || row.cons[0] || row.concern || row.grounded?.verificationQuestion
  const previous = rows[(index + rows.length - 1) % rows.length]
  const following = rows[(index + 1) % rows.length]
  const peeks = !!row.grounded && rows.length > 1
  const windowStart = Math.max(0, Math.min(index - 2, rows.length - 5))
  const next = t(lang, ['Următorul partener', 'Next partner'])
  const prev = t(lang, ['Partenerul anterior', 'Previous partner'])
  function move(position: number) {
    if (rows.length > 1) onSelect(rows[(position + rows.length) % rows.length].id)
  }
  function release(event: PointerEvent<HTMLButtonElement>) {
    const start = tracker.current
    if (!start || event.pointerId !== start.id) return
    tracker.current = null
    const dx = event.clientX - start.x, dy = Math.abs(event.clientY - start.y)
    suppressClick.current = Math.abs(dx) > 10 || dy > 10
    if (Math.abs(dx) >= 38 && Math.abs(dx) > dy * 1.5) move(index + (dx > 0 ? -1 : 1))
  }
  return <section className="sd-slides" aria-label={t(lang, ['Parteneri', 'Partners'])} aria-roledescription={t(lang, ['carusel', 'carousel'])}
    onKeyDown={event => {
      if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return
      const position = new Map([['ArrowLeft', index - 1], ['ArrowRight', index + 1], ['Home', 0], ['End', rows.length - 1]]).get(event.key)
      if (position === undefined) return
      event.preventDefault()
      move(position)
    }}>
    <div className={'sd-slide-card' + (row.grounded ? ' sd-slide-public' : '')}>
      <div className={peeks ? 'sd-slide-stage sd-slide-stage-peeks' : 'sd-slide-stage'}>
      {peeks && <button type="button" className="sd-slide-peek" aria-label={prev + ': ' + previous.name}
        onClick={() => move(index - 1)}><Portrait partner={previous}/></button>}
      <button type="button" className="sd-slide-photo" aria-description={routeHint(route, lang)} aria-label={t(lang, ['Deschide raportul: ', 'Open report: ']) + row.name}
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) { tracker.current = null; return }
          suppressClick.current = false
          tracker.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
          event.currentTarget.setPointerCapture(event.pointerId)
        }}
        onPointerCancel={() => { tracker.current = null; suppressClick.current = true }}
        onPointerUp={release}
        onClick={event => { if (!suppressClick.current || event.detail === 0) onReport(event.currentTarget) }}>
        <span key={row.id} className="sd-slide-image"><Portrait partner={row}/></span>
        <PartnerRoute route={route} lang={lang} photo />
        {!row.grounded && row.fit != null && <span className="sd-slide-fit">{t(lang, ['Potrivire', 'Match'])} · {row.fit}/100</span>}
        <span className="sd-slide-identity" aria-live="polite" aria-atomic="true">
          <small>{row.grounded && t(lang, roles[row.grounded.kind]) + ' · '}{row.category}{row.demo && ' · ' + feeLabel(lang, row.demo.member.feeCents)}</small>
          <strong>{row.demo && row.name.endsWith(' Demo')
            ? <>{row.name.slice(0, -5)}<span className="sr-only"> Demo</span></> : row.name}</strong><span className="sr-only">{index + 1} / {rows.length}</span>
          {row.grounded && <>
            <span className="sd-slide-score"><b>{row.fit ?? '–'}</b>{t(lang, ['Potrivire', 'Fit score'])}</span>
            <span className="sd-slide-summary">{row.rationale}</span>
          </>}
        </span>
      </button>
      {peeks && <button type="button" className="sd-slide-peek" aria-label={next + ': ' + following.name}
        onClick={() => move(index + 1)}><Portrait partner={following}/></button>}
      </div>
      {rows.length > 1 && <div className="sd-slide-nav">
        <button type="button" aria-label={prev} onClick={() => move(index - 1)}><ChevronLeft size={20} aria-hidden /></button>
        <span className="sd-slide-steps" aria-hidden>
          {rows.slice(windowStart, windowStart + 5).map(partner => <i key={partner.id} data-current={partner.id === row.id} />)}
        </span>
        <span className="sd-slide-count">{index + 1} / {rows.length}</span>
        <button type="button" aria-label={next} onClick={() => move(index + 1)}><ChevronRight size={20} aria-hidden /></button>
      </div>}
      <div className="sd-slide-body">
        {row.demo && <small className="sd-note">{routeHint('sandbox', lang)}</small>}
        <p><CircleCheck size={17} aria-hidden /><span><b>{t(lang, ['Avantaj', 'Strength'])}</b>{pro}</span></p>
        {con && <p><CircleHelp size={17} aria-hidden /><span><b>{t(lang, ['De verificat', 'Trade-off'])}</b>{con}</span></p>}
        <div className="sd-actions">
          {row.demo?.local && <PracticeAction demo={row.demo} lang={lang} start={onPractice} />}
          <button type="button" className={row.demo?.local ? 'sd-action' : 'sd-primary sd-action'} onClick={event => onReport(event.currentTarget)}>
            {t(lang, ['Vezi raportul', 'View report'])}<ArrowRight size={16} aria-hidden />
          </button>
          {compare}
        </div>
        {row.portrait?.creditUrl && <a className="sd-credit" href={row.portrait.creditUrl} target="_blank" rel="noreferrer">{displayCredit(row.portrait.credit, lang)}</a>}
      </div>
    </div>
  </section>
}
