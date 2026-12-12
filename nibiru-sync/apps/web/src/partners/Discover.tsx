import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Calendar, ChevronRight, CircleAlert, Coins, LoaderCircle, MapPin, Mic, SlidersHorizontal, UsersRound, X, Plus, Store, Video } from 'lucide-react'
import type { DealOfferDraft } from './Deal'
import Deal from './Deal'
import { OfferComposer, OfferOwner, OfferRecipient } from './Offer'
import { artistTypes, genreKey, interestsByKind, maxGenres, mergedGenres, asDiscovery, blankBrief, briefPayload, livePayload, categories, goals, routeFromHash, skipPartner, tidyBrief } from './discoveryModel'
import type { Brief, Discovery, Partner, TargetKind } from './discoveryModel'
import { WatchBrief, WatchInbox } from './Watch'
import { PartnerDialog, Scoreboard } from './PartnerReport'
import { BatchResearch, Research } from './Research'
import { useResearch } from './useResearch'
import { projectAsset, STATIC_PREVIEW } from './previewMode'
import './discover.css'

export type { Brief, Evidence, Partner } from './discoveryModel'

const Legacy = lazy(() => import('../App'))
const targetLabels: Record<TargetKind, string> = { brand: 'Branduri', artist: 'Artiști', creator: 'Creatori' }
const searchTarget = Object.keys(targetLabels) as TargetKind[]
function formattedDay(date: string) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString('ro-RO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

const loginDraftKey = 'nb_login_draft_v2'
const citySuggestions = ['Costinești', 'București', 'Cluj-Napoca', 'Constanța', 'Timișoara', 'Iași', 'Online']
type UpdateBrief = <K extends keyof Brief>(key: K, value: Brief[K]) => void

function Frame({ children, privateMode = false }: { children: ReactNode; privateMode?: boolean }) {
  return (
    <div className="nb-shell">
      <header className="nb-top">
        <a className="nb-brand" href="./" aria-label="Nibiru Sync, acasă">
          <svg width="46" height="32" viewBox="0 0 46 32" aria-hidden="true">
            <path fill="#9202ff" d="M0 31 12 7h10l7 11 6-12L46 0 34 25H24L17 13l-6 12z"/>
          </svg>
          Nibiru Sync
        </a>
        <span className="nb-kicker">{STATIC_PREVIEW ? 'PREVIEW PUBLIC' : privateMode ? 'Ofertă privată' : 'B2B'}</span>
      </header>
      <main className="nb-main">
        {STATIC_PREVIEW && <p className="nb-pages-banner" role="note">Preview public: explorezi catalogul și simulezi colaborări în browser. Nu există conturi, oferte partajate sau trimitere de mesaje. Nu introduce date confidențiale.</p>}
        {children}
      </main>
    </div>
  )
}

function InputRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return <label className="nb-row">
    <span className="nb-icon" aria-hidden="true">{icon}</span>
    <span><span className="nb-label">{label}</span>{children}</span>
    <ChevronRight className="nb-chevron" size={20} aria-hidden="true" />
  </label>
}

function GenrePicker({ brief, update }: { brief: Brief; update: UpdateBrief }) {
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const chosen = brief.genres
  const term = genreKey(brief.genre)
  const options = interestsByKind[brief.targetKind].filter(option => genreKey(option).includes(term) && !chosen.includes(option))
  const duplicate = chosen.some(g => genreKey(g) === term)
  const atLimit = chosen.length >= maxGenres
  const expanded = open && !atLimit
  const active = highlight < options.length ? highlight : -1

  function commit(value: string) {
    const next = mergedGenres(chosen, value)
    if (next.length > maxGenres || (brief.targetKind === 'brand' && next.some(value => !interestsByKind.brand.includes(value)))) return
    update('genres', next)
    update('genre', '')
    setHighlight(-1)
    input.current?.focus({ preventScroll: true })
    setOpen(false)
  }

  function remove(value: string) {
    update('genres', chosen.filter(g => g !== value))
    setHighlight(-1)
    input.current?.focus({ preventScroll: true })
    setOpen(true)
  }

  function keydown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      setHighlight(-1)
    } else if (event.key === 'Backspace' && !brief.genre && chosen.length) {
      remove(chosen[chosen.length - 1])
    } else if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      if (expanded && active !== -1) commit(options[active])
      else if (term) commit(options.length === 1 ? options[0] : brief.genre)
      else { setOpen(false); input.current?.blur() }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!options.length || atLimit) return
      setOpen(true)
      setHighlight(event.key === 'ArrowDown' ? (active + 1) % options.length : active < 1 ? options.length - 1 : active - 1)
    }
  }

  useLayoutEffect(() => {
    const box = list.current
    if (!expanded || active < 0 || !box) return
    const option = box.children[active] as HTMLElement
    const top = option.getBoundingClientRect().top - box.getBoundingClientRect().top
    if (top < 0) box.scrollTop += top
    else if (top + option.offsetHeight > box.clientHeight) box.scrollTop += top + option.offsetHeight - box.clientHeight
  }, [expanded, active])

  const label = { artist: 'Gen', brand: 'Domeniul brandului', creator: 'Tema conținutului' }[brief.targetKind]
  const icon = { artist: <Mic />, brand: <Store />, creator: <Video /> }[brief.targetKind]
  const hint = { artist: 'Ex. Trap, Hip-hop', brand: 'Ex. Hidratare, Telecom', creator: 'Ex. Video, Gaming' }[brief.targetKind]
  return <div className="nb-genre-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setHighlight(-1) }
  }}>
    <InputRow icon={icon} label={label}>
      <input ref={input} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={expanded}
        aria-controls="nb-genres" aria-activedescendant={expanded && active >= 0 ? 'nb-genre-' + active : undefined}
        autoComplete="off" maxLength={60} readOnly={atLimit} enterKeyHint="done"
        placeholder={atLimit ? '8 selectate' : chosen.length ? 'Adaugă o preferință' : hint}
        value={brief.genre} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={event => { update('genre', event.target.value); setOpen(true); setHighlight(-1) }}
        onKeyDown={keydown} />
    </InputRow>
    {chosen.length > 0 && <div className="nb-genres" aria-label="Preferințe selectate">
      {chosen.map(value => <button key={value} type="button" aria-label={'Elimină ' + value} onClick={() => remove(value)}>{value}<X size={15} aria-hidden="true" /></button>)}
    </div>}
    <div id="nb-genres" className="nb-genres-list" role="listbox" aria-label="Sugestii" ref={list} hidden={!expanded}>
      {options.map((option, i) => <button type="button" key={option} tabIndex={-1} role="option" aria-selected={i === active} id={'nb-genre-' + i}
        onMouseDown={event => event.preventDefault()} onClick={() => commit(option)}>{option}<Plus size={16} aria-hidden="true" /></button>)}
      {!options.length && duplicate && <span className="nb-small">Ai selectat deja această opțiune.</span>}
      {!options.length && !duplicate && term && brief.targetKind === 'brand' && <span className="nb-small">Domeniu necunoscut. Alege unul din listă.</span>}
      {!options.length && !duplicate && term && brief.targetKind !== 'brand' && <button type="button" tabIndex={-1} role="option" aria-selected="false"
        onMouseDown={event => event.preventDefault()} onClick={() => commit(brief.genre)}>Adaugă „{brief.genre}”<Plus size={16} aria-hidden="true" /></button>}
    </div>
  </div>
}

// iOS shrinks the visual viewport, not necessarily the layout viewport, for the keyboard.
// Keep the suggestions scrollable and leave the next field clear of the keyboard toolbar.
function useBriefKeyboard() {
  const ref = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    const form = ref.current
    const screen = window.visualViewport
    if (!screen || !form) return
    let frame = 0
    function position() {
      if (!form || !screen || screen.scale > 1.05) return
      const input = document.activeElement
      if (!(input instanceof HTMLElement) || !form.contains(input) || !input.matches('input:not([type=radio],[type=checkbox]),textarea,select')) return
      const picker = input.closest('.nb-genre-picker')
      const row = picker ?? input.closest('.nb-row') ?? input
      let bottom = row.getBoundingClientRect().bottom
      const top = row.getBoundingClientRect().top
      const visibleTop = screen.offsetTop + 10
      const visibleBottom = screen.offsetTop + screen.height - 54
      const location = form.querySelector('[list=nb-cities]')?.closest('.nb-row')
      if (picker && location) {
        const list = picker.querySelector<HTMLElement>('.nb-genres-list')
        const fixed = location.getBoundingClientRect().bottom - top - (list?.offsetHeight ?? 0)
        const available = Math.max(50, Math.floor(visibleBottom - visibleTop - fixed))
        form.style.setProperty('--nb-suggestion-height', available + 'px')
        bottom = location.getBoundingClientRect().bottom
      }
      const delta = Math.min(top - visibleTop, Math.max(0, bottom - visibleBottom))
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' })
    }
    function schedule() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(position)
    }
    const picker = form.querySelector('.nb-genre-picker')
    const observer = new ResizeObserver(schedule)
    if (picker) observer.observe(picker)
    form.addEventListener('focusin', schedule)
    screen.addEventListener('resize', schedule)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
      form.removeEventListener('focusin', schedule)
      screen.removeEventListener('resize', schedule)
    }
  }, [])
  return ref
}

function DiscoveryForm({ preview, liveAvailable, live, source, brief, update, submit, pending, error, login, rememberBrief }: {
  brief: Brief
  liveAvailable: boolean
  live: boolean
  source: (live: boolean) => void
  update: UpdateBrief
  submit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean
  error: string
  login: boolean
  preview: boolean
  rememberBrief: () => void
}) {
  const form = useBriefKeyboard()
  const providerId = live ? 'live' : 'research'
  const sourceLabel = live ? 'Wikidata' : 'catalog'
  return (
    <form ref={form} className="nb-brief" id="brief" onSubmit={submit} aria-busy={pending}>
      <div className="nb-intro">
        <h1 tabIndex={-1} data-nb-focus>Găsește următorul partener</h1>
        <p>Compară propunerile pentru evenimentul tău. Vezi ce se potrivește, ce merită verificat și cum să începi discuția.</p>
        <img className="nb-hero" src={projectAsset('festival.png')} alt="" />
      </div>
      <div className="nb-fields">
      <label className="nb-title-row">
        <span className="nb-label">Ce organizezi?</span>
        <input className="nb-title" aria-label="Numele evenimentului" placeholder="Numele evenimentului" autoComplete="off" maxLength={120} required value={brief.title} onChange={(event) => update('title', event.target.value)} />
      </label>
      <fieldset className="nb-segments">
        <legend className="sr-only">Ce fel de partener cauți?</legend>
        {searchTarget.map(target => (
          <label key={target}><input type="radio" name="target" checked={brief.targetKind === target} onChange={() => update('targetKind', target)} />
            <span>{targetLabels[target]}</span></label>
        ))}
      </fieldset>
      <GenrePicker brief={brief} update={update} />
      {brief.targetKind === 'artist' && <InputRow icon={<UsersRound />} label="Tip de artist">
        <select value={brief.artistType} onChange={event => update('artistType', event.target.value)}>
          {artistTypes.map(type => <option key={type.value} value={type.value}>{type.label}</option>)}
        </select>
      </InputRow>}
      {brief.targetKind === 'artist' && brief.artistType && brief.category !== (brief.artistType === 'comedian' ? categories[4] : categories[0]) &&
        <button type="button" className="nb-button nb-niche" onClick={() => update('category', brief.artistType === 'comedian' ? categories[4] : categories[0])}>
          Schimbă nișa în „{brief.artistType === 'comedian' ? categories[4] : categories[0]}” <ArrowRight size={16} aria-hidden="true" />
        </button>}
      <InputRow icon={<MapPin />} label="Locație">
        <input autoComplete="off" list="nb-cities" maxLength={100} placeholder="Oraș sau online" value={brief.city} onChange={(event) => update('city', event.target.value)} />
      </InputRow>
      <datalist id="nb-cities">{citySuggestions.map(city => <option value={city} key={city} />)}</datalist>
      <InputRow icon={<Calendar />} label="Data evenimentului">
        {brief.eventDate && <span className="nb-formatted" aria-hidden="true">{formattedDay(brief.eventDate)}</span>}
        <input type="date" value={brief.eventDate} onChange={(event) => update('eventDate', event.target.value)} />
      </InputRow>
      <InputRow icon={<Coins />} label="Buget maxim (€)">
        {brief.budgetEur && <span className="nb-formatted" aria-hidden="true">{Number(brief.budgetEur).toLocaleString('ro-RO')} €</span>}
        <input type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder="Nespecificat" value={brief.budgetEur} onChange={(event) => update('budgetEur', event.target.value)} />
      </InputRow>
      <details className="nb-options">
        <summary><SlidersHorizontal size={17} aria-hidden="true" />{brief.category} · {brief.goal}<ChevronRight size={17} aria-hidden="true" /></summary>
        <label>Nișa evenimentului<select className="nb-input" value={brief.category} onChange={(event) => update('category', event.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Obiectiv<select className="nb-input" value={brief.goal} onChange={(event) => update('goal', event.target.value)}>{goals.map(c => <option key={c}>{c}</option>)}</select></label>
        <label>Publicul tău<input className="nb-input" placeholder="Ex. Alergători amatori, 25–40 de ani" autoComplete="off" maxLength={240} value={brief.audience} onChange={(event) => update('audience', event.target.value)} /></label>
        <label>Contribuție și condiții<textarea className="nb-input" placeholder="Ex. Stand de sampling și promovare în 2 newslettere." rows={2} maxLength={500} value={brief.contribution} onChange={(event) => update('contribution', event.target.value)} /></label>
        <p className="nb-small">{live ? 'Wikidata filtrează după tip și cel puțin o preferință recunoscută.' : brief.targetKind === 'brand' ? 'Afișăm brandurile din cel puțin un domeniu selectat.' : 'Preferințele ordonează rezultatele. E suficientă o potrivire cu una dintre ele.'} Data și bugetul sunt repere pentru negociere, nu confirmări ale disponibilității sau tarifului.</p>
      </details>
      {!login && liveAvailable && <fieldset className="nb-segments nb-source" disabled={pending}>
        <legend>Unde cauți?</legend>
        <label><input type="radio" name="source" checked={!live} onChange={() => source(false)} /><span>Catalog</span></label>
        <label><input type="radio" name="source" checked={live} onChange={() => source(true)} /><span>LIVE · Wikidata</span></label>
      </fieldset>}
      {!login && live && <div className="nb-batch-toggle" key={providerId}>
        <label><input type="checkbox" name="live" required disabled={pending} aria-describedby="nb-live-note" />Accept o căutare LIVE cu posibile costuri API</label>
        <p id="nb-live-note">Pentru profesioniști 18+. Căutăm parteneri din România în Wikidata. Gemini primește datele publice găsite și filtrele recunoscute, nu numele evenimentului, bugetul, data sau notițele. Ideile generate nu confirmă disponibilitatea.</p>
      </div>}
      {!login && !live && !STATIC_PREVIEW && <div className="nb-batch-toggle" key={providerId}>
        <label><input type="checkbox" name="research" value="yes" disabled={pending || preview} aria-describedby="nb-research-note" />Caută și cercetează pe web cu Gemini</label>
        <p id="nb-research-note">{preview
          ? 'În această versiune de test, căutarea LIVE și Gemini sunt dezactivate. Rezultatele provin din catalog.'
          : 'Opțional, 18+ · O singură cerere, cu posibile costuri API. Google poate păstra 30 de zile criteriile publice. Rezultatul este separat de catalog.'}</p>
      </div>}
      {error && <p className="nb-alert" role="alert"><CircleAlert size={18} aria-hidden="true" /> {error}</p>}
      {error && live && !pending && <button className="nb-button" type="button" onClick={() => source(false)}>Revino la catalog</button>}
      {login
        ? <a className="nb-button nb-primary" href="/api/v1/login" onClick={rememberBrief}>Intră în cont <ArrowRight size={18} aria-hidden="true" /></a>
        : <button className="nb-button nb-primary" disabled={pending} type="submit">{pending && <LoaderCircle className="nb-spin" size={18} aria-hidden="true" />}{pending ? 'Căutăm parteneri…' : `Caută ${targetLabels[brief.targetKind].toLowerCase()}${live ? ' LIVE' : ''}`}</button>}
      <p className="nb-small" role="status">{pending ? 'Căutăm în ' + sourceLabel + '.' : 'Până la 5 propuneri din ' + sourceLabel + '.'}</p>
      </div>
    </form>
  )
}

function PartnerArt({ category, index }: { category: string; index: number }) {
  const visual = /sport|hidratar|fitness/i.test(category) ? 'flow'
    : /financ|retail|banc/i.test(category) ? 'grid'
    : ['rings', 'flow', 'grid'][index % 3]
  return (
    <svg viewBox="0 0 640 220" preserveAspectRatio="xMidYMid slice" className={`nb-art nb-art--${visual}`} aria-hidden="true">
      {visual === 'rings' && <g fill="none" stroke="currentColor">
        <circle cx="478" cy="85" r="118" strokeWidth="31" opacity=".31" />
        <circle cx="528" cy="106" r="128" strokeWidth="1.5" opacity=".72" />
        <circle cx="520" cy="96" r="98" strokeWidth="7" opacity=".42" />
        <circle cx="550" cy="100" r="60" strokeWidth="1" opacity=".8" />
        <path d="M75 41h93m-93 9h52M417 169h110m-82 10h111" strokeWidth="1" opacity=".37" />
      </g>}
      {visual === 'flow' && <g fill="none" stroke="currentColor">
        <path d="M247 233C394 198 397 65 527 42s141 28 141 28" strokeWidth="36" opacity=".2" />
        <path d="M234 228C410 176 414 47 548 32s139 38 139 38" strokeWidth="2" opacity=".83" />
        <path d="M285 239C421 197 435 84 552 64s130 22 130 22" strokeWidth="6" opacity=".6" />
        <path d="M346 240c130-55 130-139 231-152s109 16 109 16M341 260c155-58 150-135 246-150s99 20 99 20" strokeWidth="1" opacity=".63" />
      </g>}
      {visual === 'grid' && <g fill="none" stroke="currentColor" transform="rotate(-18 488 89)">
        <rect x="376" y="-25" width="233" height="230" rx="44" strokeWidth="20" opacity=".18" />
        <rect x="396" y="12" width="186" height="169" rx="28" strokeWidth="2" opacity=".88" />
        <rect x="430" y="42" width="117" height="110" rx="22" strokeWidth="8" opacity=".5" />
        <path d="M354 180h280M350 191h284M407 8v153M555 8v153" opacity=".3" />
      </g>}
    </svg>
  )
}

function PartnerImage({ partner, index }: { partner: Partner; index: number }) {
  const [failed, setFailed] = useState(false)
  if (partner.portrait && !failed) return <>
    {partner.portrait.logo && <PartnerArt category={partner.category} index={index} />}
    <img className="nb-photo" data-logo={partner.portrait.logo} decoding="async" referrerPolicy="no-referrer"
      src={partner.portrait.url} alt="" onError={() => setFailed(true)} />
    {partner.portrait.commons
      ? <span className="nb-credit nb-commons-credit">
        <a href={partner.portrait.creditUrl} target="_blank" rel="noopener noreferrer" title={partner.portrait.commons.title}>
          {partner.portrait.commons.artist}
        </a>
        <a href={partner.portrait.commons.licenseUrl} target="_blank" rel="noopener noreferrer">{partner.portrait.commons.license}</a>
      </span>
      : <a className="nb-credit" href={partner.portrait.creditUrl} target="_blank" rel="noopener noreferrer">{partner.portrait.credit}</a>}
  </>
  return <PartnerArt category={partner.category} index={index} />
}

function Carousel({ preview, batch, partners, onSelect, startedAt, brief, onSkip, busy }: {
  brief: Brief
  preview: boolean
  busy: boolean
  batch: ReturnType<typeof useResearch>
  onSkip: (index: number) => void
  partners: Partner[]
  onSelect: (partner: Partner, index: number) => void
  startedAt: number
}) {
  const railRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(startedAt)
  const count = partners.length
  const [panel, setPanel] = useState<{ index: number; contact: boolean } | null>(null)
  const heading = partners[0].live ? targetLabels[brief.targetKind] + ' · LIVE' : { artist: 'Artiști potriviți', brand: 'Branduri potrivite', creator: 'Creatori potriviți' }[brief.targetKind]
  const current = partners[Math.min(active, count - 1)]
  const selected = panel && partners[panel.index]
  function inspect(index: number, contact: boolean) {
    if (busy || batch.pending) return
    reveal(index, 'instant')
    setPanel({ index, contact })
  }

  function reveal(index: number, behavior?: ScrollBehavior) {
    const rail = railRef.current
    const card = rail?.children.item(index)
    if (!rail || !(card instanceof HTMLElement)) return
    const trackBounds = rail.getBoundingClientRect()
    const cardBounds = card.getBoundingClientRect()
    rail.scrollTo({ left: rail.scrollLeft + cardBounds.left + cardBounds.width / 2 - trackBounds.left - trackBounds.width / 2,
      behavior: behavior ?? (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth') })
    setActive(index)
  }

  useLayoutEffect(() => {
    reveal(startedAt, 'instant')
  }, [startedAt, partners])

  function trackPosition() {
    const rail = railRef.current
    if (!rail) return
    const bounds = rail.getBoundingClientRect()
    const center = bounds.left + bounds.width / 2
    let best = 0
    let distance = Number.POSITIVE_INFINITY
    Array.from(rail.children).forEach((card, index) => {
      const box = card.getBoundingClientRect()
      const delta = Math.abs(box.left + box.width / 2 - center)
      if (delta < distance) {
        best = index
        distance = delta
      }
    })
    setActive(best)
  }

  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return
    const target = event.key === 'ArrowLeft' ? active - 1
      : event.key === 'ArrowRight' ? active + 1
      : event.key === 'Home' ? 0
      : event.key === 'End' ? count - 1 : null
    if (target === null) return
    event.preventDefault()
    reveal(Math.max(0, Math.min(count - 1, target)))
  }

  return (
    <div className="nb-carousel" role="region" aria-label="Parteneri recomandați" aria-roledescription="carusel">
      <div className="nb-carousel-controls">
        <h1 tabIndex={-1} data-nb-focus>{heading}</h1>
        <span className="nb-carousel-index">{active + 1} / {count}</span>
      </div>
      {count > 1 && <div className="nb-nav" aria-label="Controale carusel">

        <div className="nb-carousel-buttons">
          <button type="button" className="nb-arrow" aria-label="Partenerul anterior" onClick={() => reveal(active - 1)} disabled={active === 0}><ArrowLeft size={17} aria-hidden="true" /></button>
          <button type="button" className="nb-arrow" aria-label="Următorul partener" onClick={() => reveal(active + 1)} disabled={active === count - 1}><ArrowRight size={17} aria-hidden="true" /></button>
        </div>
      </div>}
      <div className="nb-shortlist" role="group" ref={railRef} tabIndex={count > 1 ? 0 : undefined} onScroll={trackPosition} onKeyDown={handleKeys} aria-label="Glisează sau folosește tastele săgeată pentru a compara">
        {partners.map((partner, index) => (
          <article className="nb-partner" data-current={active === index} key={partner.name} aria-label={`Partenerul ${index + 1} din ${count}: ${partner.name}`}>
            <div className="nb-partner-header">
              <PartnerImage key={partner.id || partner.name} partner={partner} index={index} />
              <div className="nb-partner-banner">
                <h2>{partner.name}</h2><p>{partner.category}</p>
              </div>
            </div>
            <div className="nb-partner-body">
              <Scoreboard partner={partner} kind={brief.targetKind} />
              <div className="nb-procontra">
                <div className="nb-reason"><h3>{partner.live ? 'IDEE' : 'PRO'}</h3><p>{partner.live ? partner.activation : partner.pros[1] || partner.pros[0] || partner.rationale}</p></div>
                <div className="nb-reason"><h3>{partner.live ? 'ÎNTREABĂ' : 'CONTRA'}</h3><p>{partner.cons[0] || partner.concern || 'Interesul și disponibilitatea rămân de confirmat.'}</p></div>
              </div>
              <button type="button" className="nb-detail" aria-haspopup="dialog" aria-label={`Raport pentru ${partner.name}`} disabled={busy || batch.pending} onClick={() => inspect(index, false)}>
                {batch.pending ? 'Așteptăm cercetarea…' : 'Vezi raportul'} <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </article>
        ))}
      </div>
      {count > 1 && <div className="nb-dots" aria-label="Alege o recomandare">
        {partners.map((partner, index) => <button key={partner.name} aria-current={index === active ? 'true' : undefined} aria-label={`Mergi la ${partner.name}`} onClick={() => reveal(index)} type="button"><span /></button>)}
      </div>}
      <div className="nb-card-actions">
        <button type="button" className="nb-button" disabled={busy} onClick={() => onSkip(active)}>Skip</button>
        <button type="button" className="nb-button nb-primary" disabled={busy || batch.pending} aria-haspopup="dialog" onClick={() => inspect(active, true)}>Contactează</button>
      </div>
      <p className="sr-only" aria-live="polite">{current.name} · {active + 1} din {count}</p>
      {panel && selected && <PartnerDialog preview={preview} batch={batch} partner={selected} brief={brief} contact={panel.contact} onClose={() => setPanel(null)} onAnalyze={() => onSelect(selected, panel.index)} />}
    </div>
  )
}

function Shortlist({ preview, batch, discovery, brief, onSelect, startedAt, onEdit, onChange }: {
  batch: ReturnType<typeof useResearch>
  preview: boolean
  discovery: Discovery
  brief: Brief
  onSelect: (partner: Partner, index: number) => void
  onChange: (discovery: Discovery, index: number) => void
  startedAt: number
  onEdit: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  async function skip(index: number) {
    if (request.current || !discovery.partners[index]) return
    const excluded = [...(discovery.skipped ?? []), ...discovery.partners]
    let refill: Discovery | undefined
    if (discovery.mode !== 'live' && !discovery.reserve.length && discovery.hasMore) {
      const controller = new AbortController()
      request.current = controller
      const timeout = window.setTimeout(() => controller.abort(), 15000)
      setBusy(true)
      setStatus('Verificăm dacă există și alte opțiuni…')
      try {
        const body = { ...briefPayload(brief), excludeNames: excluded.map(p => p.name), excludeIds: excluded.map(p => p.id).filter(Boolean) }
        if (STATIC_PREVIEW) {
          const { discoverPages } = await import('./pagesCatalog')
          refill = asDiscovery(await discoverPages(body, controller.signal), excluded)
        } else {
          const response = await fetch('/api/v1/partners/discover', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body), signal: controller.signal,
          })
          if (!response.ok) throw new Error()
          refill = asDiscovery(await response.json(), excluded)
        }
        if (refill.mode !== discovery.mode) throw new Error('Unexpected discovery source')
      } catch {
        setStatus('Nu am putut actualiza lista. Am păstrat selecția. Încearcă din nou.')
        return
      } finally {
        window.clearTimeout(timeout)
        request.current = null
        setBusy(false)
      }
    }
    const next = skipPartner(discovery, index, refill)
    const nextIndex = Math.max(0, Math.min(index, next.partners.length - 1))
    onChange(next, nextIndex)
    setStatus(next.partners.length === discovery.partners.length ? `În locul propunerii apare ${next.partners[index].name}.` : 'Nu mai avem alte propuneri verificate pentru aceste criterii.')
  }

  return (
    <section className="nb-result">
      {discovery.mode === 'live'
        ? discovery.partners.length > 0 && <p className="nb-small nb-live-note">Wikidata · România. Idei de la Gemini. Skip nu pornește altă căutare.</p>
        : <BatchResearch state={batch} />}
      {discovery.partners.length
        ? <Carousel preview={preview} batch={batch} partners={discovery.partners} startedAt={startedAt} onSelect={onSelect} brief={brief} onSkip={skip} busy={busy} />
        : <div className="nb-empty"><h1 tabIndex={-1} data-nb-focus>{discovery.skipped?.length ? 'Ai parcurs toate propunerile' : 'Niciun partener cu surse suficiente'}</h1><p>Încearcă o altă nișă sau modifică filtrele.</p><button className="nb-button nb-primary" type="button" onClick={onEdit}>Revino la brief</button></div>}
      {status && <p className="nb-small" role="status">{status}</p>}
      {discovery.partners.length > 0 && <button type="button" className="nb-button nb-back" onClick={onEdit}><ArrowLeft size={18} aria-hidden="true" /> Editează brief-ul</button>}
      <p className="nb-small nb-criteria">{[brief.title, targetLabels[brief.targetKind], brief.category, brief.genres.join(', '), brief.artistType && artistTypes.find(t => t.value === brief.artistType)?.label, brief.city, brief.eventDate.split('-').reverse().join('.'), brief.budgetEur && `Buget: ${brief.budgetEur} €`].filter(Boolean).join(' · ')}</p>
      <p className="nb-small">{discovery.notice || (discovery.mode === 'live' ? 'Wikidata · date publice CC0. Cere confirmarea disponibilității direct de la partener.' : 'Exemplele nu confirmă interesul, bugetul sau disponibilitatea.')}</p>
      {discovery.mode !== 'live' && !batch.active && !preview && <Research onStart={() => {
        void batch.search(brief)
        window.scrollTo(0, 0)
      }} />}
      {discovery.mode !== 'live' && (preview ? <p className="nb-small">Urmărirea căutărilor și alertele nu sunt disponibile în versiunea de test.</p> : <WatchBrief brief={brief} />)}
    </section>
  )
}

function initialBrief(): Brief {
  if (STATIC_PREVIEW) return { ...blankBrief, targetKind: 'artist', category: categories[0], goal: goals[0] }
  try {
    const raw = sessionStorage.getItem(loginDraftKey)
    if (raw) {
      const saved = JSON.parse(raw)
      const age = Date.now() - saved.created
      if (typeof saved.created === 'number' && age >= 0 && age < 10 * 60 * 1000
        && saved.brief && Object.keys(blankBrief).every((key) => key === 'genres'
          ? Array.isArray(saved.brief.genres) && saved.brief.genres.length <= maxGenres && saved.brief.genres.every((g: unknown) => typeof g === 'string')
          : typeof saved.brief[key] === 'string')) {
        return tidyBrief(saved.brief)
      }
    }
  } catch { /* Draft recovery is optional. */ }
  return { ...blankBrief, targetKind: 'artist', category: categories[0], goal: goals[0] }
}

function Workflow() {
  const batch = useResearch()
  const [brief, setBrief] = useState<Brief>(initialBrief)
  const [discovery, setDiscovery] = useState<Discovery | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [partner, setPartner] = useState<Partner | null>(null)
  const [offer, setOffer] = useState<DealOfferDraft | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(STATIC_PREVIEW)
  const [liveAvailable, setLiveAvailable] = useState(false)
  const [live, setLive] = useState(false)
  const [login, setLogin] = useState(false)
  const request = useRef<AbortController | null>(null)
  const stage = offer ? 'offer' : partner ? 'deal' : discovery ? 'shortlist' : 'brief'

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (STATIC_PREVIEW) return
    try { sessionStorage.removeItem(loginDraftKey) } catch { /* Draft recovery is optional. */ }
    const controller = new AbortController()
    void fetch('/api/v1/session', { signal: controller.signal, cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((session) => {
        if (session?.mode === 'login') setLogin(true)
        setPreview(session?.preview === true)
        setLiveAvailable(session?.preview !== true && session?.mode !== 'login' && session?.liveResearchAvailable === true)
      })
      .catch(() => undefined)
    return () => controller.abort()
  }, [])
  const stageRef = useRef<HTMLDivElement>(null)
  const prev = useRef(stage)
  useEffect(() => {
    if (prev.current === stage) return
    prev.current = stage
    window.scrollTo(0, 0)
    const target = Array.from(stageRef.current?.querySelectorAll<HTMLElement>('[data-nb-focus]') ?? []).find((item) => !item.closest('[hidden]')) ?? stageRef.current
    target?.focus({ preventScroll: true })
  }, [stage])

  // Keep different filters for each tab without persisting the brief or sending hidden preferences.
  const filters = useRef<Partial<Record<TargetKind, Pick<Brief, 'genre' | 'genres' | 'artistType'>>>>({})
  function update<K extends keyof Brief>(key: K, value: Brief[K]) {
    if (request.current) return
    if (key === 'targetKind' && value !== brief.targetKind) {
      filters.current[brief.targetKind] = { genre: brief.genre, genres: brief.genres, artistType: brief.artistType }
      const targetKind = value as TargetKind
      const preferences = filters.current[targetKind] ?? { genre: '', genres: [], artistType: '' }
      setBrief(current => ({ ...current, targetKind, ...preferences }))
      return
    }
    setBrief((current) => ({ ...current, [key]: value }))
  }

  function source(next: boolean) {
    if (request.current || batch.pending || (next && !liveAvailable)) return
    batch.reset()
    setLive(next)
    setError('')
  }

  function rememberBrief() {
    try {
      sessionStorage.setItem(loginDraftKey, JSON.stringify({ created: Date.now(), brief: tidyBrief(brief) }))
    } catch { /* Continue to sign in even when storage is disabled. */ }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || batch.pending) return
    const payload = briefPayload(brief)
    if (!payload.title || !payload.category || !payload.goal) {
      setError('Completează numele, nișa și obiectivul evenimentului.')
      return
    }
    if (payload.genres.length > maxGenres) {
      setError('Alege cel mult 8 genuri sau interese.')
      return
    }
    if (payload.targetKind === 'brand' && payload.genres.some(value => !interestsByKind.brand.includes(value))) {
      setError('Alege domeniul brandului din lista de sugestii sau lasă câmpul gol.')
      event.currentTarget.querySelector<HTMLInputElement>('.nb-genre-picker input')?.focus()
      return
    }
    const checkbox = event.currentTarget.elements.namedItem(live ? 'live' : 'research')
    if (live && (!liveAvailable || preview || !(checkbox instanceof HTMLInputElement) || !checkbox.checked)) {
      setError('Pentru căutarea LIVE, confirmă cererea sau revino la catalog.')
      return
    }
    batch.reset()
    if (!preview && checkbox instanceof HTMLInputElement && checkbox.checked) {
      checkbox.checked = false
      if (!live) void batch.search(brief)
    }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError('')
    let timedOut = false
    const timeout = window.setTimeout(() => { timedOut = true; controller.abort() }, live ? 55_000 : 30_000)
    try {
      if (STATIC_PREVIEW) {
        const { discoverPages } = await import('./pagesCatalog')
        const result = asDiscovery(await discoverPages(payload, controller.signal))
        setSelectedIndex(0)
        setBrief(current => ({ ...current, genres: payload.genres, genre: '' }))
        setDiscovery(result)
        return
      }
      const response = await fetch(live ? '/api/v1/partners/live' : '/api/v1/partners/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(live ? livePayload(brief) : payload),
        cache: 'no-store',
        signal: controller.signal,
      })
      if (live && !response.ok) {
        setError(response.status === 401 || response.status === 403 ? 'Contul nu are acces la căutarea LIVE.'
          : response.status === 429 ? 'Ai atins limita de căutări LIVE.'
          : response.status === 503 ? 'Căutarea LIVE nu este disponibilă în această sesiune.'
          : 'Căutarea LIVE nu a returnat un răspuns verificabil.')
        return
      }
      if (response.status === 401) {
        setLogin(true)
        setError('Intră în cont ca să poți căuta parteneri.')
        return
      }
      if (!response.ok) {
        setError(response.status === 429 ? 'Sunt prea multe căutări acum. Încearcă din nou în câteva momente.' : 'Căutarea nu este disponibilă acum. Încearcă din nou.')
        return
      }
      const data = asDiscovery(await response.json())
      if ((data.mode === 'live') !== live) throw new Error('Unexpected discovery source')
      setSelectedIndex(0)
      setBrief(current => ({ ...current, genres: payload.genres, genre: '' }))
      setDiscovery(data)
    } catch {
      if (!controller.signal.aborted || timedOut) setError(timedOut ? 'Căutarea a durat prea mult. Încearcă din nou.' : 'Nu am putut verifica rezultatele. Încearcă din nou.')
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) {
        request.current = null
        setPending(false)
      }
    }
  }

  return (
    <div className="nb-stage" ref={stageRef} tabIndex={-1}>
      {partner && <div hidden={Boolean(offer)}><Deal readOnly={STATIC_PREVIEW} brief={tidyBrief(brief)} partner={partner} onBack={() => setPartner(null)} onOffer={setOffer} /></div>}
      {offer && !STATIC_PREVIEW && <OfferComposer draft={offer} onBack={() => setOffer(null)} />}
      {!partner && (discovery ? <Shortlist preview={preview} batch={batch} discovery={discovery} onChange={(data, index) => { setSelectedIndex(index); setDiscovery(data) }} brief={tidyBrief(brief)} startedAt={selectedIndex} onSelect={(candidate, index) => { setSelectedIndex(index); setPartner(candidate) }} onEdit={() => { batch.reset(); setDiscovery(null) }} />
        : <DiscoveryForm preview={preview} liveAvailable={liveAvailable} live={live} source={source} brief={brief} update={update} submit={submit} pending={pending || batch.pending} error={error} login={login} rememberBrief={rememberBrief} />)}
      {!discovery && !pending && <BatchResearch state={batch} />}
      {!partner && !preview && !login && <WatchInbox />}
    </div>
  )
}

export default function Discover() {
  const [route, setRoute] = useState(() => routeFromHash(window.location.hash))
  useEffect(() => {
    const refresh = () => setRoute(routeFromHash(window.location.hash))
    window.addEventListener('hashchange', refresh)
    return () => window.removeEventListener('hashchange', refresh)
  }, [])
  if (STATIC_PREVIEW && route) return <Frame><section className="nb-empty"><h1>Link indisponibil în preview</h1><p>Ofertele private se deschid doar în aplicația conectată, nu pe GitHub Pages.</p><a className="nb-button" href="./">Deschide catalogul</a></section></Frame>
  if (route?.name === 'offer') return <Frame privateMode><OfferRecipient key={route.token} token={route.token} /></Frame>
  if (route?.name === 'manage') return <Frame privateMode><OfferOwner key={route.token} ownerToken={route.token} /></Frame>
  if (!STATIC_PREVIEW && new URLSearchParams(window.location.search).get('legacy') === '1') return <Suspense fallback={<p role="status">Se deschide versiunea anterioară…</p>}><Legacy /></Suspense>
  return <Frame><Workflow /></Frame>
}
