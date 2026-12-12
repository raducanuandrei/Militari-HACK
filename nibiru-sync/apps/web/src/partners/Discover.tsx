import { ConnectDirectory } from './InternalConnect'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, Calendar, ChevronRight, CircleAlert, Coins, Globe, LoaderCircle, MapPin, Mic, SlidersHorizontal, UsersRound, X, Plus, Store, Video } from 'lucide-react'
import { LanguageSwitch } from '../i18n/LanguageSwitch'
import { useLocale, type Locale } from '../i18n/locale'
import { text } from '../i18n/messages'
import { localizedOptions, optionLabel } from '../i18n/options'
import type { DealOfferDraft } from './Deal'
import Deal from './Deal'
import { OfferComposer, OfferOwner, OfferRecipient } from './Offer'
import { invitation, englishInvitation } from './discoveryModel'
import { artistTypes, genreKey, interestsByKind, maxGenres, mergedGenres, asDiscovery, blankBrief, briefPayload, livePayload, categories, goals, routeFromHash, skipPartner, submittedBrief, tidyBrief, defaultLiveMarket, isLiveMarket, liveMarkets } from './discoveryModel'
import type { Brief, Discovery, LiveMarket, Partner, TargetKind } from './discoveryModel'
import { advanceRound, nextStep, shownProfiles } from './discoveryRounds'
import { WatchBrief } from './Watch'
import { ConnectView, PartnerTabs, ProfileView } from './PartnerTabs'
import type { PartnerTab } from './PartnerTabs'
import { readProfile, skippedProfile, skipProfile, storeProfile, type PartnerProfile } from './profileSession'
import { PartnerDialog, PartnerReasons, Scoreboard } from './PartnerReport'
import { ArtistPhoto } from './ArtistPhoto'
import { MusicCover } from './MusicCover'
import { catalogDisplay, displayCredit } from './catalogDisplay'
import { hasCover } from './clipMetadata'
import { musicPreview } from './musicPreview'
import { LiveLoading, PartnerArt } from './LiveLoading'
import { BatchResearch, Research } from './Research'
import { useResearch } from './useResearch'
import { StrategyPlanner } from './StrategyPlanner'
import { projectAsset, STATIC_PREVIEW } from './previewMode'
import './discover.css'

export type { Brief, Evidence, Partner } from './discoveryModel'

const Legacy = lazy(() => import('../App'))
const searchTarget: TargetKind[] = ['brand', 'artist', 'creator']
const targets = {
  ro: { brand: 'Branduri', artist: 'Artiști', creator: 'Creatori' },
  en: { brand: 'Brands', artist: 'Artists', creator: 'Creators' },
}
type Copy = [ro: string, en: string]

function formattedDay(date: string, locale: Locale) {
  return new Date(date + 'T12:00:00Z').toLocaleDateString(locale === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

const loginDraftKey = 'nb_login_draft_v2'
const citySuggestions = ['Costinești', 'București', 'Cluj-Napoca', 'Constanța', 'Timișoara', 'Iași', 'Online']
type UpdateBrief = <K extends keyof Brief>(key: K, value: Brief[K]) => void

function Frame({ children, privateMode = false, pilot = false }: { children: ReactNode; privateMode?: boolean; pilot?: boolean }) {
  const { locale, setLocale, t } = useLocale()
  return (
    <div className="nb-shell">
      <header className="nb-top">
        <a className="nb-brand" href={privateMode ? './' : '#discover'} aria-label={t('SYNQ, acasă', 'SYNQ, home')}>
          <img width="40" height="40" src={projectAsset('nibiru-mark.svg')} alt="" />
          SYNQ
        </a>
        {privateMode && <span className="nb-kicker">{t('Ofertă privată', 'Private offer')}</span>}
        <LanguageSwitch locale={locale} onChange={setLocale} />
      </header>
      <main className="nb-main">
        {STATIC_PREVIEW && <p className="nb-pages-banner" role="note">{t('Preview public: explorezi catalogul și simulezi colaborări în browser. Nu există conturi, oferte partajate sau trimitere de mesaje. Nu introduce date confidențiale.', 'Public preview: explore the catalog and simulate partnerships in your browser. Accounts, shared offers and messaging are unavailable. Do not enter confidential data.')}</p>}
        {pilot && <p className="nb-pages-banner" role="note">{t('Poți căuta parteneri și simula oferte. Trimiterea, linkurile private și alertele sunt dezactivate în pilot.', 'You can find partners and simulate offers. Sending, private links and alerts are disabled in this pilot.')}</p>}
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

// Search displayed labels, but submit the original catalog vocabulary even
// when a preference is typed directly and the user skips the suggestions.
function catalogTerms(kind: TargetKind, typed: string) {
  return typed.split(/[,;/]/).map(value => {
    const key = genreKey(value)
    return interestsByKind[kind].find(choice => genreKey(optionLabel('en', choice)) === key) ?? value
  }).join(',')
}

function GenrePicker({ brief, update }: { brief: Brief; update: UpdateBrief }) {
  const { locale, t } = useLocale()
  const [open, setOpen] = useState(false)
  const [highlight, setHighlight] = useState(-1)
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const chosen = brief.genres
  const term = genreKey(brief.genre)
  const options = interestsByKind[brief.targetKind].filter(option => !chosen.includes(option) &&
    (genreKey(option).includes(term) || genreKey(optionLabel(locale, option)).includes(term)))
  const duplicate = chosen.some(g => genreKey(g) === term || genreKey(optionLabel(locale, g)) === term)
  const atLimit = chosen.length >= maxGenres
  const expanded = open && !atLimit
  const active = highlight < options.length ? highlight : -1

  function commit(value: string) {
    const next = mergedGenres(chosen, catalogTerms(brief.targetKind, value))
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

  const label = { artist: t('Gen', 'Genre'), brand: t('Domeniul brandului', 'Brand category'), creator: t('Tema conținutului', 'Content topic') }[brief.targetKind]
  const icon = { artist: <Mic />, brand: <Store />, creator: <Video /> }[brief.targetKind]
  const hint = { artist: t('Ex. Trap, Hip-hop', 'e.g. Trap, Hip-hop'), brand: t('Ex. Hidratare, Telecom', 'e.g. Hydration, Telecom'), creator: t('Ex. Video, Gaming', 'e.g. Video, Gaming') }[brief.targetKind]
  return <div className="nb-genre-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) { setOpen(false); setHighlight(-1) }
  }}>
    <InputRow icon={icon} label={label}>
      <input ref={input} role="combobox" aria-label={label} aria-autocomplete="list" aria-expanded={expanded}
        aria-controls="nb-genres" aria-activedescendant={expanded && active >= 0 ? 'nb-genre-' + active : undefined}
        autoComplete="off" maxLength={60} readOnly={atLimit} enterKeyHint="done"
        placeholder={atLimit ? t('8 selectate', '8 selected') : chosen.length ? t('Adaugă o preferință', 'Add a preference') : hint}
        value={brief.genre} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={event => { update('genre', event.target.value); setOpen(true); setHighlight(-1) }}
        onKeyDown={keydown} />
    </InputRow>
    {chosen.length > 0 && <div className="nb-genres" aria-label={t('Preferințe selectate', 'Selected preferences')}>
      {chosen.map(value => <button key={value} type="button" aria-label={t('Elimină ', 'Remove ') + optionLabel(locale, value)} onClick={() => remove(value)}>{optionLabel(locale, value)}<X size={15} aria-hidden="true" /></button>)}
    </div>}
    <div id="nb-genres" className="nb-genres-list" role="listbox" aria-label={t('Sugestii', 'Suggestions')} ref={list} hidden={!expanded}>
      {options.map((option, i) => <button type="button" key={option} tabIndex={-1} role="option" aria-selected={i === active} id={'nb-genre-' + i}
        onMouseDown={event => event.preventDefault()} onClick={() => commit(option)}>{optionLabel(locale, option)}<Plus size={16} aria-hidden="true" /></button>)}
      {!options.length && duplicate && <span className="nb-small">{t('Ai selectat deja această opțiune.', 'You already selected this option.')}</span>}
      {!options.length && !duplicate && term && brief.targetKind === 'brand' && <span className="nb-small">{t('Domeniu necunoscut. Alege unul din listă.', 'Unknown category. Choose one from the list.')}</span>}
      {!options.length && !duplicate && term && brief.targetKind !== 'brand' && <button type="button" tabIndex={-1} role="option" aria-selected="false"
        onMouseDown={event => event.preventDefault()} onClick={() => commit(brief.genre)}>{t(`Adaugă „${brief.genre}”`, `Add “${brief.genre}”`)}<Plus size={16} aria-hidden="true" /></button>}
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

function DiscoveryForm({ compare, profile, applyProfile, liveAvailable, live, source, market, selectMarket, brief, update, submit, pending, error, login, rememberBrief }: {
  brief: Brief
  compare: () => void
  profile: PartnerProfile | null
  applyProfile: () => void
  liveAvailable: boolean
  live: boolean
  source: (live: boolean) => void
  market: LiveMarket
  selectMarket: (value: string) => void
  update: UpdateBrief
  submit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean
  error: string
  login: boolean
  rememberBrief: () => void
}) {
  const { locale, t } = useLocale()
  const form = useBriefKeyboard()
  const searchLabel = {
    artist: text(locale, 'discover.searchArtists'),
    brand: text(locale, 'discover.searchBrands'),
    creator: text(locale, 'discover.searchCreators'),
  }[brief.targetKind]
  const suggestedCategory = brief.artistType === 'comedian' ? categories[4] : categories[0]
  const providerId = live ? 'live' : 'research'
  const sourceLabel = live ? 'Wikidata · ' + optionLabel(locale, liveMarkets[market]) : 'catalog'
  return (
    <form ref={form} className="nb-brief" id="brief" onSubmit={submit} aria-busy={pending}>
      <div className="nb-intro">
        <h1 tabIndex={-1} data-nb-focus>{text(locale, 'discover.title')}</h1>
        <p>{text(locale, 'discover.description')} {t('Vezi ce se potrivește, ce merită verificat și cum să începi discuția.', 'See who fits, what to check and how to start a conversation.')}</p>
        <button type="button" className="nb-button nb-plan-entry" onClick={compare} disabled={pending}>
          {text(locale, 'strategy.open')} <ArrowRight size={18} aria-hidden="true"/>
        </button>
        <picture className="nb-stage-photo">
          <source type="image/webp" srcSet={projectAsset('festival.webp')} />
          <img className="nb-hero" src={projectAsset('festival.png')} alt="" />
        </picture>
        {profile && <div className="nb-profile-filters">
          <a href="#profile">{profile.name || { brand: 'Brand', creator: 'Creator', artist: 'Artist' }[profile.role]} <ChevronRight size={14} aria-hidden="true" /></a>
          {profile.category !== brief.category || profile.goal !== brief.goal
            ? <button type="button" disabled={pending} onClick={applyProfile}>{t('Aplică filtrele din profil', 'Apply profile filters')}</button>
            : <span>{optionLabel(locale, profile.category)} · {optionLabel(locale, profile.goal)}</span>}
        </div>}
      </div>
      <div className="nb-fields">
      <label className="nb-title-row">
        <span className="nb-label">{text(locale, 'discover.name')} <small>{t('(opțional)', '(optional)')}</small></span>
        <input className="nb-title" aria-label={text(locale, 'discover.name')} name="eventName" placeholder={t('Ex. Campanie de vară', 'e.g. Summer campaign')} autoComplete="off" maxLength={120} value={brief.title} onChange={(event) => update('title', event.target.value)} />
      </label>
      <fieldset className="nb-segments">
        <legend className="sr-only">{t('Ce partener cauți?', 'Who are you looking for?')}</legend>
        {searchTarget.map(target => (
          <label key={target}><input type="radio" name="target" checked={brief.targetKind === target} onChange={() => update('targetKind', target)} />
            <span>{targets[locale][target]}</span></label>
        ))}
      </fieldset>
      {!login && liveAvailable && <fieldset className="nb-segments nb-source" disabled={pending}>
        <legend>{t('Unde cauți?', 'Where should we search?')}</legend>
        <label><input type="radio" name="source" checked={live} onChange={() => source(true)} /><span>LIVE · Gemini</span></label>
        <label><input type="radio" name="source" checked={!live} onChange={() => source(false)} /><span>{text(locale, 'discover.catalog')}</span></label>
      </fieldset>}
      {!login && live && <div className="nb-live-market">
        <InputRow icon={<Globe />} label={t('Piața partenerilor', 'Partner market')}>
          <select aria-label={t('Piața partenerilor', 'Partner market')} aria-describedby="nb-market-note" value={market} disabled={pending} onChange={(event) => selectMarket(event.target.value)}>
            {Object.entries(liveMarkets).map(([code, label]) => <option value={code} key={code}>{optionLabel(locale, label)}</option>)}
          </select>
        </InputRow>
        <p id="nb-market-note" className="nb-small">{t('Alegi țara în care cauți parteneri. Locația proiectului rămâne neschimbată.', 'Choose the country to search for partners in. This does not change your project location.')}</p>
      </div>}
      <GenrePicker brief={brief} update={update} />
      {brief.targetKind === 'artist' && <InputRow icon={<UsersRound />} label={t('Tip de artist', 'Artist type')}>
        <select value={brief.artistType} onChange={event => update('artistType', event.target.value)}>
          {artistTypes.map(type => <option key={type.value} value={type.value}>{optionLabel(locale, type.label)}</option>)}
        </select>
      </InputRow>}
      {brief.targetKind === 'artist' && brief.artistType && brief.category !== suggestedCategory &&
        <button type="button" className="nb-button nb-niche" onClick={() => update('category', suggestedCategory)}>
          {t(`Schimbă nișa în „${suggestedCategory}”`, `Switch to “${optionLabel(locale, suggestedCategory)}”`)} <ArrowRight size={16} aria-hidden="true" />
        </button>}
      <InputRow icon={<MapPin />} label={t('Locație', 'Location')}>
        <input autoComplete="off" list="nb-cities" maxLength={100} placeholder={t('Oraș sau online', 'City or online')} value={brief.city} onChange={(event) => update('city', event.target.value)} />
      </InputRow>
      <datalist id="nb-cities">{citySuggestions.map(city => <option value={city} key={city} />)}</datalist>
      <InputRow icon={<Calendar />} label={text(locale, 'discover.date')}>
        {brief.eventDate && <span className="nb-formatted" aria-hidden="true">{formattedDay(brief.eventDate, locale)}</span>}
        <input type="date" value={brief.eventDate} onChange={(event) => update('eventDate', event.target.value)} />
      </InputRow>
      <InputRow icon={<Coins />} label={t('Buget maxim (€)', 'Maximum budget (€)')}>
        {brief.budgetEur && <span className="nb-formatted" aria-hidden="true">{Number(brief.budgetEur).toLocaleString(locale === 'ro' ? 'ro-RO' : 'en-GB')} €</span>}
        <input type="number" inputMode="decimal" min="0" max="10000000" step="0.01" placeholder={t('Nespecificat', 'Not specified')} value={brief.budgetEur} onChange={(event) => update('budgetEur', event.target.value)} />
      </InputRow>
      <details className="nb-options">
        <summary><SlidersHorizontal size={17} aria-hidden="true" />{optionLabel(locale, brief.category)} · {optionLabel(locale, brief.goal)}<ChevronRight size={17} aria-hidden="true" /></summary>
        <label>{t('Nișa proiectului', 'Project category')}<select className="nb-input" value={brief.category} onChange={(event) => update('category', event.target.value)}>{localizedOptions(locale, categories).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>{t('Obiectiv', 'Goal')}<select className="nb-input" value={brief.goal} onChange={(event) => update('goal', event.target.value)}>{localizedOptions(locale, goals).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label>{t('Publicul tău', 'Your audience')}<input className="nb-input" placeholder={t('Ex. Alergători amatori, 25–40 de ani', 'e.g. Recreational runners, age 25–40')} autoComplete="off" maxLength={240} value={brief.audience} onChange={(event) => update('audience', event.target.value)} /></label>
        <label>{t('Contribuție și condiții', 'Contribution and terms')}<textarea className="nb-input" placeholder={t('Ex. Stand de sampling și promovare în 2 newslettere.', 'e.g. Sampling booth and promotion in two newsletters.')} rows={2} maxLength={500} value={brief.contribution} onChange={(event) => update('contribution', event.target.value)} /></label>
        <p className="nb-small">{live ? t('Wikidata filtrează după tip și cel puțin o preferință recunoscută.', 'Wikidata filters by type and at least one recognized preference.') : brief.targetKind === 'brand' ? t('Afișăm brandurile din cel puțin un domeniu selectat.', 'We show brands in at least one selected category.') : t('Preferințele ordonează rezultatele. E suficientă o potrivire cu una dintre ele.', 'Preferences rank the results. Matching one is enough.')} {t('Data și bugetul sunt repere pentru negociere, nu confirmări ale disponibilității sau tarifului.', 'The date and budget are starting points, not confirmation of availability or rates.')}</p>
      </details>
      {!login && live && <div className="nb-batch-toggle" key={providerId + market}>
        <label><input type="checkbox" name="live" required disabled={pending} aria-describedby="nb-live-note" />{t('Accept o căutare LIVE cu posibile costuri API', 'I agree to a LIVE search that may incur API charges')}</label>
        <p id="nb-live-note">{t('Pentru profesioniști 18+. Căutăm profiluri publice în Wikidata pentru piața selectată. Gemini primește datele publice găsite și filtrele recunoscute, nu numele proiectului, bugetul, data sau notițele. Ideile generate nu confirmă disponibilitatea.', 'For professionals aged 18+. We look up public Wikidata profiles in your chosen market. Gemini gets the public results and recognized filters, not your project name, budget, date or notes. Generated ideas do not confirm availability.')}</p>
      </div>}
      {!STATIC_PREVIEW && !login && !live && !liveAvailable && <p className="nb-small">{t('Catalog local. Căutarea pe internet cu Gemini necesită acces la serviciul LIVE.', 'Local catalog. Gemini web search requires LIVE access.')}</p>}
      {!login && !live && liveAvailable && <div className="nb-batch-toggle" key={providerId}>
        <label><input type="checkbox" name="research" value="yes" disabled={pending} aria-describedby="nb-research-note" />{t('Caută și cercetează pe web cu Gemini', 'Research on the web with Gemini')}</label>
        <p id="nb-research-note">{t('Opțional, 18+ · O singură cerere, cu posibile costuri API. Google poate păstra 30 de zile criteriile publice (tip, nișă, obiectiv, preferințe, oraș și piață: România). Rezultatul este separat de catalog.', 'Optional, 18+ · One request that may incur API charges. Google may retain public criteria for 30 days (type, category, goal, preferences, city and market: Romania). Research results are separate from the catalog.')}</p>
      </div>}
      {error && <p className="nb-alert" role="alert" tabIndex={-1}><CircleAlert size={18} aria-hidden="true" /> {error}</p>}
      {error && live && !pending && <button className="nb-button" type="button" onClick={() => source(false)}>{t('Revino la catalog', 'Return to catalog')}</button>}
      {login
        ? <a className="nb-button nb-primary" href="/api/v1/login" onClick={rememberBrief}>{t('Intră în cont', 'Sign in')} <ArrowRight size={18} aria-hidden="true" /></a>
        : <button className="nb-button nb-primary" disabled={pending} type="submit">{pending && <LoaderCircle className="nb-spin" size={18} aria-hidden="true" />}{pending ? text(locale, 'discover.loading') : searchLabel + (live ? ' LIVE' : '')}</button>}
      <p className="nb-small" role="status">{pending ? t('Căutăm în ', 'Searching in ') + sourceLabel + '.' : t('Până la 5 propuneri din ', 'Up to 5 suggestions from ') + sourceLabel + '.'}</p>
      </div>
    </form>
  )
}

function PartnerImage({ partner, index, kind }: { partner: Partner; index: number; kind: TargetKind }) {
  const { locale } = useLocale()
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
      : <a className="nb-credit" href={partner.portrait.creditUrl} target="_blank" rel="noopener noreferrer">{displayCredit(partner.portrait.credit, locale)}</a>}
  </>
  const clip = musicPreview(kind, partner)
  if (hasCover(clip)) return <MusicCover clip={clip} />
  if (kind === 'artist') return <ArtistPhoto partner={partner} />
  return <PartnerArt category={partner.category} index={index} />
}

// Only in memory, scoped to this brief. Keep invitations through a deal,
// a failed request, or another page of results; never send them to search.
function useInvitations() {
  const { t } = useLocale()
  const [values, set] = useState<Record<string, string>>({})
  const [target, setTarget] = useState<{ partner: Partner; brief: Brief }>()
  function open(partner: Partner, brief: Brief) {
    setTarget({ partner, brief })
    window.location.hash = '#connect'
  }
  function forPartner(partner: Partner) {
    const key = JSON.stringify([partner.live === true, partner.id, partner.name])
    return {
      draft: values[key],
      saveDraft: (message: string) => set(previous => ({ ...previous, [key]: message })),
    }
  }
  const contact = target && {
    ...target,
    message: forPartner(target.partner).draft ?? t(invitation(target.brief, target.partner), englishInvitation(target.brief, target.partner)),
    saveDraft: forPartner(target.partner).saveDraft,
    close: () => setTarget(undefined),
  }
  return { forPartner, open, contact, reset: () => { set({}); setTarget(undefined) } }
}

type Invitations = ReturnType<typeof useInvitations>

// A second view of the same selection, never a second search or a second
// invitation draft. Only the desktop layout exposes these extra details.
export function DiscoverySnapshot({ partner, brief, preview, disabled, onAnalyze }: {
  partner: Partner
  brief: Brief
  preview: boolean
  disabled: boolean
  onAnalyze: () => void
}) {
  const { t, locale } = useLocale()
  const source = catalogDisplay(partner, locale).evidence[0]
  const terms = brief.targetKind === 'brand'
    ? t('Contribuție', 'Contribution')
    : t('Onorariu', 'Fee')
  const estimate = partner.live || partner.costEur === null ? null
    : partner.costEur.toLocaleString(locale === 'ro' ? 'ro-RO' : 'en-GB', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0 })
  const date = brief.eventDate && new Date(brief.eventDate + 'T12:00:00Z').toLocaleDateString(
    locale === 'ro' ? 'ro-RO' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  return <aside className="nb-discover-snapshot" aria-label={t('Detalii despre partener', 'Partner details')}>
    <header>
      <span>{t('Colaborare cu', 'Partner with')}</span>
      <h2>{partner.name}</h2>
      {brief.title && <p>{brief.title}</p>}
    </header>
    {source && <div className="nb-snapshot-source">
      <a href={source.url} target="_blank" rel="noopener noreferrer">
        <Globe size={17} aria-hidden="true" />
        {source.title}
        <ArrowUpRight size={17} aria-hidden="true" />
      </a>
      {source.detail && <p>{source.detail}</p>}
    </div>}
    <dl>
      <div>
        <dt><Calendar size={17} aria-hidden="true" />{t('Disponibilitate', 'Availability')}</dt>
        <dd>{date && <time dateTime={brief.eventDate}>{date} · </time>}{t('De confirmat', 'Unconfirmed')}</dd>
      </div>
      <div>
        <dt><Coins size={17} aria-hidden="true" />{terms}</dt>
        <dd>{estimate === null ? t('De negociat', 'To negotiate') : t('Reper: ', 'Reference: ') + estimate}</dd>
      </div>
    </dl>
    <button className="nb-button" type="button" disabled={disabled} onClick={onAnalyze}>
      {preview ? t('Simulează oferta', 'Simulate offer') : t('Pregătește oferta', 'Prepare offer')}
      <ArrowRight size={17} aria-hidden="true" />
    </button>
  </aside>
}

function Carousel({ preview, batch, partners, onSelect, startedAt, brief, onSkip, busy, invitations }: {
  invitations: Invitations
  brief: Brief
  preview: boolean
  busy: boolean
  batch: ReturnType<typeof useResearch>
  onSkip: (index: number) => void
  partners: Partner[]
  onSelect: (partner: Partner, index: number) => void
  startedAt: number
}) {
  const { t, locale } = useLocale()
  const railRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(startedAt)
  const count = partners.length
  const [panel, setPanel] = useState<{ index: number; contact: boolean } | null>(null)
  const heading = partners[0].live
    ? targets[locale][brief.targetKind] + ' · LIVE'
    : { artist: t('Artiști din catalog', 'Catalog artists'), brand: t('Branduri potrivite', 'Matching brands'), creator: t('Creatori potriviți', 'Matching creators') }[brief.targetKind]
  const current = partners[Math.min(active, count - 1)]
  const selected = panel && partners[panel.index]
  useEffect(() => {
    // Back from a report must not leave the hidden tab holding a modal focus trap.
    if (!panel) return
    const dismiss = () => setPanel(null)
    window.addEventListener('hashchange', dismiss)
    return () => window.removeEventListener('hashchange', dismiss)
  }, [panel])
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
    if (!bounds.width) return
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
    <div className="nb-carousel nb-compare" role="region" aria-label={t('Parteneri recomandați', 'Recommended partners')} aria-roledescription={t('carusel', 'carousel')}>
      <div className="nb-carousel-controls">
        <h1 tabIndex={-1} data-nb-focus>{heading}</h1>
        <span className="nb-carousel-index">{active + 1} / {count}</span>
      </div>
      {count > 1 && <div className="nb-nav" aria-label={t('Controale carusel', 'Carousel controls')}>

        <div className="nb-carousel-buttons">
          <button type="button" className="nb-arrow" aria-label={t('Partenerul anterior', 'Previous partner')} onClick={() => reveal(active - 1)} disabled={active === 0}><ArrowLeft size={17} aria-hidden="true" /></button>
          <button type="button" className="nb-arrow" aria-label={t('Următorul partener', 'Next partner')} onClick={() => reveal(active + 1)} disabled={active === count - 1}><ArrowRight size={17} aria-hidden="true" /></button>
        </div>
      </div>}
      <div className="nb-shortlist" role="group" ref={railRef} tabIndex={count > 1 ? 0 : undefined} onScroll={trackPosition} onKeyDown={handleKeys} aria-label={t('Glisează sau folosește tastele săgeată pentru a compara', 'Swipe or use the arrow keys to compare')}>
        {partners.map((partner, index) => (
          <article className="nb-partner" data-current={active === index} key={partner.name} aria-label={t(`Partenerul ${index + 1} din ${count}: ${partner.name}`, `Partner ${index + 1} of ${count}: ${partner.name}`)}>
            <div className="nb-partner-header">
              <PartnerImage key={partner.id || partner.name} partner={partner} index={index} kind={brief.targetKind} />
              <div className="nb-partner-banner">
                <h2>{partner.name}</h2><p>{catalogDisplay(partner, locale).category}</p>
              </div>
            </div>
            <div className="nb-partner-body">
              <Scoreboard partner={partner} kind={brief.targetKind} />
              <PartnerReasons partner={partner} brief={brief} />
              <button type="button" className="nb-detail" aria-haspopup="dialog" aria-label={t('Raport pentru ', 'Report for ') + partner.name} disabled={busy || batch.pending} onClick={() => inspect(index, false)}>
                {batch.pending ? t('Așteptăm cercetarea…', 'Research in progress…') : t('Vezi raportul', 'View report')} <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
          </article>
        ))}
      </div>
      {count > 1 && <div className="nb-dots" aria-label={t('Alege o recomandare', 'Choose a recommendation')}>
        {partners.map((partner, index) => <button key={partner.name} aria-current={index === active ? 'true' : undefined} aria-label={t('Mergi la ', 'Go to ') + partner.name} onClick={() => reveal(index)} type="button"><span /></button>)}
      </div>}
      <div className="nb-card-actions">
        <DiscoverySnapshot partner={current} brief={brief} preview={preview} disabled={busy || batch.pending}
          onAnalyze={() => onSelect(current, active)} />
        <button type="button" className="nb-button" disabled={busy} onClick={() => onSkip(active)}>Skip</button>
        <button type="button" className="nb-button nb-primary" disabled={busy || batch.pending} onClick={() => invitations.open(current, brief)}>{t('Contactează', 'Contact')}</button>
      </div>
      <p className="sr-only" aria-live="polite">{current.name} · {active + 1} {t('din', 'of')} {count}</p>
      {panel && selected && <PartnerDialog preview={preview} batch={batch} partner={selected} brief={brief}
        {...invitations.forPartner(selected)} openContact={() => { setPanel(null); invitations.open(selected, brief) }} contact={panel.contact} onClose={() => setPanel(null)} onAnalyze={() => onSelect(selected, panel.index)} />}
    </div>
  )
}

const moreLabels = { artist: 'discover.moreArtists', brand: 'discover.moreBrands', creator: 'discover.moreCreators' } as const

function NextRound({ data, market, kind, busy, liveAvailable, submit, advance, edit }: {
  data: Discovery; market: LiveMarket; kind: TargetKind; busy: boolean; liveAvailable: boolean
  submit: (event: FormEvent<HTMLFormElement>) => void; advance: () => void; edit: () => void
}) {
  const { locale, t } = useLocale()
  const step = nextStep(data)
  const label = text(locale, moreLabels[kind])
  if (step === 'live' && liveAvailable) {
    return <form className="nb-batch-toggle nb-next-round" onSubmit={submit}>
      <label><input type="checkbox" name="nextLive" required disabled={busy} />
        {t('Accept o nouă căutare LIVE cu posibile costuri API', 'I agree to another LIVE search that may incur API charges')}
      </label>
      <p>{t(`Aceleași filtre și piață (${liveMarkets[market]}), fără profilurile afișate deja. Pentru profesioniști 18+.`, `Same filters and market (${optionLabel(locale, liveMarkets[market])}), excluding previous results. For professionals aged 18+.`)}</p>
      <button className="nb-button" type="submit" disabled={busy}>{label} <ArrowRight size={17} aria-hidden="true" /></button>
    </form>
  }
  const filters = step !== 'reserve' && step !== 'catalog'
  return <div className="nb-next-round">
    <button className="nb-button" type="button" disabled={busy} onClick={filters ? edit : advance}>
      {label} {filters ? <SlidersHorizontal size={17} aria-hidden="true"/> : <ArrowRight size={17} aria-hidden="true" />}
    </button>
    <p className="nb-small">{filters
      ? t('Modifică filtrele sau nișa în brief. Păstrăm ce ai completat.', 'Change the filters or category in your brief. We keep your other entries.')
      : step === 'catalog' ? t('Continuă în catalog cu aceleași filtre.', 'Continue in the catalog with the same filters.')
      : t('Arată profilurile rămase în această rundă, fără o nouă cerere.', 'Show the remaining profiles in this round without a new request.')}</p>
  </div>
}

function liveError(status: number): Copy {
  if (status === 401 || status === 403) return ['Contul nu are acces la căutarea LIVE.', 'This account does not have LIVE search access.']
  if (status === 429) return ['Căutarea LIVE este ocupată sau limita a fost atinsă. Încearcă mai târziu.', 'LIVE search is busy or the limit has been reached. Try again later.']
  if (status === 502) return ['Răspuns incomplet de la Wikidata sau Gemini. Încearcă mai târziu.', 'Wikidata or Gemini returned an incomplete response. Try again later.']
  if (status === 503) return ['Căutarea LIVE nu este disponibilă în această sesiune.', 'LIVE search is unavailable in this session.']
  return ['Căutarea LIVE nu a returnat un răspuns verificabil.', 'LIVE search did not return verifiable results.']
}

// Only localize known provider notices. Never rewrite a source, a user
// entry or text generated during an earlier search.
function discoveryNotice(locale: Locale, notice: string) {
  if (locale === 'ro') return notice
  switch (notice) {
    case 'Catalog documentat. Nu confirmă tarifele, disponibilitatea ori interesul. Gemini nu este activ pe linkul public.':
      return 'Catalog examples do not confirm fees, availability or interest. Gemini is not enabled on the public link.'
    case 'Rezultate din catalogul public. Nu confirmă interesul, disponibilitatea sau câștigurile unei colaborări noi.':
      return 'Public catalog results do not confirm interest, availability or the returns from a new partnership.'
    case 'Selecție din catalog, pe baza nișei și a filtrelor alese. Orașul și publicul ajută la ordonarea rezultatelor. Nu confirmă interesul, disponibilitatea sau câștigurile unei colaborări noi.':
      return 'Catalog suggestions are based on your category and filters, ranked using location and audience. These examples do not confirm interest, availability or future results.'
    case 'Wikidata · date publice CC0. Gemini propune idei, nu confirmă tarife sau rezervări.':
      return 'Wikidata · public CC0 data. Gemini suggests ideas, not confirmed rates or bookings.'
    default: return notice
  }
}

function Shortlist({ preview, liveAvailable, batch, discovery, brief, market, onSelect, startedAt, onEdit, onChange, onNext, error, invitations }: {
  invitations: Invitations
  onNext: (event: FormEvent<HTMLFormElement>) => void
  error: string
  batch: ReturnType<typeof useResearch>
  preview: boolean
  liveAvailable: boolean
  discovery: Discovery
  brief: Brief
  market: LiveMarket
  onSelect: (partner: Partner, index: number) => void
  onChange: (discovery: Discovery, index: number) => void
  startedAt: number
  onEdit: () => void
}) {
  const [busy, setBusy] = useState(false)
  const { t, locale } = useLocale()
  const [status, setStatus] = useState<Copy | null>(null)
  const artistType = artistTypes.find(entry => entry.value === brief.artistType)
  const notice = discoveryNotice(locale, discovery.notice)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  const [previous, setPrevious] = useState<Partner | null>(null)
  useEffect(() => {
    if (!previous) return
    const close = () => setPrevious(null)
    window.addEventListener('hashchange', close)
    return () => window.removeEventListener('hashchange', close)
  }, [previous])

  const step = nextStep(discovery)
  const history = discovery.skipped ?? []
  const filtersOnly = step === 'filters' || (step === 'live' && !liveAvailable)
  const section = useRef<HTMLElement>(null)
  const focusNewList = useRef(false)
  useLayoutEffect(() => {
    if (!focusNewList.current || !section.current || section.current.closest('[hidden]')) return
    focusNewList.current = false
    section.current.scrollIntoView({ block: 'start', behavior: 'instant' })
    section.current.querySelector<HTMLElement>('[data-nb-focus]')?.focus({ preventScroll: true })
  }, [discovery])

  async function advance(index?: number) {
    if (request.current || (index !== undefined ? !discovery.partners[index] : !['reserve','catalog'].includes(step))) return
    const excluded = shownProfiles(discovery)
    let refill: Discovery | undefined
    if (step === 'catalog') {
      const controller = new AbortController()
      request.current = controller
      const timeout = window.setTimeout(() => controller.abort(), 15000)
      setBusy(true)
      setStatus(['Verificăm dacă există și alte opțiuni…', 'Checking for more matches…'])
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
        setStatus(['Nu am putut actualiza lista. Am păstrat selecția. Încearcă din nou.', 'Could not update the list. We kept your selection. Try again.'])
        return
      } finally {
        window.clearTimeout(timeout)
        request.current = null
        setBusy(false)
      }
    }
    if (index === undefined) {
      focusNewList.current = true
      setStatus(null)
      onChange(advanceRound(discovery, refill), 0)
      return
    }
    const next = skipPartner(discovery, index, refill)
    if (!next.partners.length) focusNewList.current = true
    const nextIndex = Math.max(0, Math.min(index, next.partners.length - 1))
    onChange(next, nextIndex)
    const replacement = next.partners.length === discovery.partners.length
    const name = replacement ? next.partners[index].name : discovery.partners[index].name
    setStatus(replacement ? [`În locul propunerii apare ${name}.`, `Now showing ${name}.`] : [`Ai trecut peste ${name}.`, `You skipped ${name}.`])
  }

  return (
    <section ref={section} className="nb-result">
      <p className="nb-small nb-live-note">{discovery.mode === 'live'
        ? 'Wikidata · ' + optionLabel(locale, liveMarkets[market]) + (discovery.partners.length ? t('. Idei de la Gemini. Skip nu pornește altă căutare.', '. Ideas from Gemini. Skipping does not start another search.') : '')
        : t('Catalog local · România', 'Local catalog · Romania')}</p>
      {error && <p className="nb-alert" role="alert" tabIndex={-1}><CircleAlert size={18} aria-hidden="true" /> {error}</p>}
      <BatchResearch state={batch} />
      {discovery.partners.length
        ? <Carousel preview={preview} batch={batch} partners={discovery.partners} startedAt={startedAt} onSelect={onSelect} brief={brief} onSkip={advance} busy={busy} invitations={invitations} />
        : <div className="nb-empty">
          <h1 tabIndex={-1} data-nb-focus>{discovery.mode === 'catalog'
            ? (history.length ? t('Ai parcurs catalogul pentru aceste filtre', 'No more catalog results for these filters') : t('Nicio potrivire în catalog', 'No matches in the catalog'))
            : (history.length ? t('Ai parcurs această rundă', 'You’ve reached the end of this round') : t('Nicio potrivire pentru aceste filtre', 'No matches for these filters'))}</h1>
          {!error && <p>{!history.length && notice ? notice
            : filtersOnly ? t('Nu mai sunt profiluri noi pentru această căutare.', 'No new profiles match this search.')
            : t('Poți căuta alte profiluri fără să le repeți pe cele afișate deja.', 'Find more profiles without repeating previous results.')}</p>}
        </div>}
      {status && discovery.partners.length > 0 && <p className="nb-small" role="status">{t(...status)}</p>}
      {filtersOnly && discovery.partners.length > 0 && !error && <p className="nb-small">{t('Acestea sunt ultimele profiluri pentru filtrele alese.', 'These are the last profiles matching your filters.')}</p>}
      <NextRound key={history.length} data={discovery} market={market} kind={brief.targetKind}
        busy={busy || batch.pending} liveAvailable={liveAvailable} submit={onNext} advance={() => void advance()} edit={onEdit} />
      {history.length > 0 && <details className="nb-round-history nb-research">
        <summary>{t('Profiluri anterioare', 'Previous profiles')} ({history.length}) <ChevronRight size={17} aria-hidden="true" /></summary>
        <p className="nb-small">{t('Rapoartele și invitațiile editate rămân aici doar pe durata acestei căutări.', 'Reports and edited invitations stay here only for this search.')}</p>
        {history.map(item => <button key={item.id || item.name} type="button" className="nb-button" disabled={busy || batch.pending}
          aria-haspopup="dialog" onClick={() => setPrevious(item)}>{item.name}
          {invitations.forPartner(item).draft !== undefined && <small>{t('Invitație editată', 'Edited invitation')}</small>}
          <ChevronRight size={17} aria-hidden="true" /></button>)}
      </details>}
      {previous && <PartnerDialog preview={preview} batch={batch} partner={previous} brief={brief}
        {...invitations.forPartner(previous)} openContact={() => { setPrevious(null); invitations.open(previous, brief) }} contact={false} onClose={() => setPrevious(null)} onAnalyze={() => onSelect(previous, startedAt)} />}
      {!filtersOnly && <button type="button" disabled={busy} className="nb-button nb-back" onClick={onEdit}><ArrowLeft size={18} aria-hidden="true" /> {t('Editează brief-ul', 'Edit brief')}</button>}
      <p className="nb-small nb-criteria">{[
        brief.title, targets[locale][brief.targetKind], optionLabel(locale, brief.category),
        brief.genres.map(genre => optionLabel(locale, genre)).join(', '),
        brief.artistType && artistType && optionLabel(locale, artistType.label),
        brief.city, brief.eventDate && (locale === 'ro' ? brief.eventDate.split('-').reverse().join('.') : formattedDay(brief.eventDate, locale)),
        brief.budgetEur && t(`Buget: ${brief.budgetEur} €`, `Budget: €${brief.budgetEur}`),
      ].filter(Boolean).join(' · ')}</p>
      {discovery.partners.length > 0 && <p className="nb-small">{notice || (discovery.mode === 'live' ? t('Wikidata · date publice CC0. Cere confirmarea disponibilității direct de la partener.', 'Wikidata · public CC0 data. Confirm availability directly with the partner.') : t('Exemplele nu confirmă interesul, bugetul sau disponibilitatea.', 'Examples do not confirm interest, budget or availability.'))}</p>}
      {liveAvailable && !batch.active && <Research onStart={() => {
        void batch.search(brief, undefined, discovery.mode === 'live' ? market : defaultLiveMarket)
        window.scrollTo(0, 0)
      }} />}
      {discovery.mode !== 'live' && (preview ? <p className="nb-small">{t('Urmărirea căutărilor și alertele nu sunt disponibile în versiunea de test.', 'Search tracking and alerts are unavailable in preview.')}</p> : <WatchBrief brief={submittedBrief(brief, t('Proiect fără nume', 'Untitled project'))} />)}
    </section>
  )
}

function loginBrief(): Brief | null {
  if (STATIC_PREVIEW) return null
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
  return null
}

type SessionCapabilities = {
  mode: 'login' | 'demo' | 'user'
  preview?: boolean
  readOnly?: boolean
  liveResearchAvailable?: boolean
}

function Workflow({ session, tab, landing, visitedConnect }: { visitedConnect: boolean; session: SessionCapabilities | null | undefined; tab: PartnerTab; landing: boolean }) {
  const batch = useResearch()
  const invitations = useInvitations()
  const [profile, setProfile] = useState(readProfile)
  const [storageFailed, setStorageFailed] = useState(false)
  const [recovered] = useState(loginBrief)
  const [brief, setBrief] = useState<Brief>(() => recovered ?? {
    ...blankBrief, targetKind: 'artist', category: profile?.category ?? categories[0], goal: profile?.goal ?? goals[0],
  })
  const [intro, setIntro] = useState(() => landing && !profile && !recovered && !skippedProfile())
  const welcome = intro && landing
  const [planning, setPlanning] = useState<boolean | null>(null)
  const [discovery, setDiscovery] = useState<Discovery | null>(null)
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [partner, setPartner] = useState<Partner | null>(null)
  const [offer, setOffer] = useState<DealOfferDraft | null>(null)
  const [pending, setPending] = useState(false)
  const { t, locale } = useLocale()
  const [errorCopy, setError] = useState<Copy | null>(null)
  const error = errorCopy ? t(...errorCopy) : ''
  const [preferLive, setLive] = useState(true)
  const [market, setMarket] = useState<LiveMarket>(defaultLiveMarket)
  const [expired, setExpired] = useState(false)
  const preview = STATIC_PREVIEW || session?.mode !== 'user' || session.preview === true || session.readOnly === true
  const login = expired || session?.mode === 'login'
  const liveAvailable = !STATIC_PREVIEW && !login && session?.mode === 'user' && session.preview !== true && session.liveResearchAvailable === true
  const live = liveAvailable && preferLive
  function searchBrief() {
    return { ...brief, genre: catalogTerms(brief.targetKind, brief.genre) }
  }
  const request = useRef<AbortController | null>(null)
  const stage = planning ? 'strategy' : pending && live ? 'pending' : offer ? 'offer' : partner ? 'deal' : discovery ? 'shortlist' : 'brief'

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    if (STATIC_PREVIEW) return
    try { sessionStorage.removeItem(loginDraftKey) } catch { /* Draft recovery is optional. */ }
  }, [])
  const stageRef = useRef<HTMLDivElement>(null)
  function dismissWelcome() {
    setIntro(false)
    skipProfile()
  }
  useEffect(() => {
    // Following a tab link skips setup; Back must not cover an existing draft.
    if (!intro) return
    window.addEventListener('hashchange', dismissWelcome, { once: true })
    return () => window.removeEventListener('hashchange', dismissWelcome)
  }, [intro])
  function applyProfile(value: PartnerProfile) {
    if (request.current || batch.pending || discovery || partner || offer) return
    setBrief(current => ({ ...current, category: value.category, goal: value.goal }))
  }
  function saveProfile(value: PartnerProfile | null) {
    setStorageFailed(!storeProfile(value))
    setProfile(value)
    if (welcome && value) {
      applyProfile(value)
      setIntro(false)
    }
  }
  const view = welcome ? 'welcome' : tab === 'discover' ? stage : tab
  const prev = useRef(view)
  useLayoutEffect(() => {
    if (prev.current === view) return
    prev.current = view
    // Give the result card and its actions the available height. The masthead
    // and preview notice remain immediately above, reachable by scrolling up.
    const alert = tab === 'discover' && stageRef.current?.querySelector<HTMLElement>('.nb-alert[tabindex]:not([hidden] *)')
    if (alert) {
      alert.scrollIntoView({ block: 'center', behavior: 'instant' })
      alert.focus({ preventScroll: true })
      return
    }
    const top = (view === 'shortlist' || view === 'pending') && stageRef.current
      ? window.scrollY + stageRef.current.getBoundingClientRect().top - 8 : 0
    window.scrollTo({ top, behavior: 'instant' })
    const target = Array.from(stageRef.current?.querySelectorAll<HTMLElement>('[data-nb-focus]') ?? []).find((item) => !item.closest('[hidden]')) ?? stageRef.current
    target?.focus({ preventScroll: true })
  }, [view, tab])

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
    setError(null)
  }

  function selectMarket(value: string) {
    if (request.current || batch.pending || !liveAvailable || !isLiveMarket(value)) return
    setMarket(value)
    setError(null)
  }

  function rememberBrief() {
    try {
      sessionStorage.setItem(loginDraftKey, JSON.stringify({ created: Date.now(), brief: tidyBrief(searchBrief()) }))
    } catch { /* Continue to sign in even when storage is disabled. */ }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current || batch.pending) return
    const query = searchBrief()
    const payload = briefPayload(query)
    if (!payload.category || !payload.goal) {
      setError(['Completează nișa și obiectivul proiectului.', 'Choose your project category and goal.'])
      return
    }
    if (payload.genres.length > maxGenres) {
      setError(['Alege cel mult 8 genuri sau interese.', 'Select up to 8 genres or interests.'])
      return
    }
    if (payload.targetKind === 'brand' && payload.genres.some(value => !interestsByKind.brand.includes(value))) {
      setError(['Alege domeniul brandului din lista de sugestii sau lasă câmpul gol.', 'Choose a brand category from the suggestions or leave the field blank.'])
      event.currentTarget.querySelector<HTMLInputElement>('.nb-genre-picker input')?.focus()
      return
    }
    const excluded = discovery ? shownProfiles(discovery) : []
    const nextRound = Boolean(discovery)
    if (discovery && (!live || nextStep(discovery) !== 'live')) return
    const checkbox = event.currentTarget.elements.namedItem(nextRound ? 'nextLive' : live ? 'live' : 'research')
    if (live && (!liveAvailable || !isLiveMarket(market) || !(checkbox instanceof HTMLInputElement) || !checkbox.checked)) {
      setError(['Pentru căutarea LIVE, confirmă cererea sau revino la catalog.', 'Confirm the LIVE request or return to the catalog.'])
      return
    }
    if (!nextRound) {
      batch.reset()
      invitations.reset()
    }
    if (checkbox instanceof HTMLInputElement && checkbox.checked) {
      checkbox.checked = false
      if (!live && liveAvailable) void batch.search(query, undefined, defaultLiveMarket)
    }
    const controller = new AbortController()
    request.current = controller
    setPending(true)
    setError(null)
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
        body: JSON.stringify(live ? {
          ...livePayload(query, market),
          ...(nextRound && {
            excludeIds: excluded.map(partner => partner.id),
            excludeNames: excluded.map(partner => partner.name),
          }),
        } : payload),
        cache: 'no-store',
        signal: controller.signal,
      })
      if (live && !response.ok) {
        if (response.status === 401) {
          setExpired(true)
          setLive(false)
        }
        setError(liveError(response.status))
        return
      }
      if (response.status === 401) {
        setExpired(true)
        setError(['Intră în cont ca să poți căuta parteneri.', 'Sign in to find partners.'])
        return
      }
      if (!response.ok) {
        setError(response.status === 429 ? ['Sunt prea multe căutări acum. Încearcă din nou în câteva momente.', 'Too many searches. Try again in a moment.'] : ['Căutarea nu este disponibilă acum. Încearcă din nou.', 'Search is unavailable right now. Try again.'])
        return
      }
      const data = asDiscovery(await response.json(), excluded)
      if ((data.mode === 'live') !== live) throw new Error('Unexpected discovery source')
      setSelectedIndex(0)
      setBrief(current => ({ ...current, genres: payload.genres, genre: '' }))
      setDiscovery(discovery ? advanceRound(discovery, data) : data)
    } catch {
      if (!controller.signal.aborted || timedOut) setError(timedOut ? ['Căutarea a durat prea mult. Încearcă din nou.', 'Search timed out. Try again.'] : ['Nu am putut verifica rezultatele. Încearcă din nou.', 'Could not verify the results. Try again.'])
    } finally {
      window.clearTimeout(timeout)
      if (request.current === controller) {
        request.current = null
        setPending(false)
      }
    }
  }

  const resume = planning ? t('Continuă strategia', 'Continue strategy') : offer ? t('Continuă oferta', 'Continue offer') : partner ? t('Continuă analiza', 'Continue analysis')
    : pending && live ? t('Vezi căutarea în curs', 'View search in progress') : discovery ? t('Revino la rezultate', 'Back to results') : brief.title ? t('Continuă căutarea', 'Continue search') : t('Descoperă parteneri', 'Find partners')
  return (
    <div className="nb-stage" ref={stageRef} tabIndex={-1}>
      <div hidden={tab !== 'discover' || welcome}>
        {storageFailed && !discovery && <p role="status" className="nb-alert">{t('Profilul nu s-a putut salva în browser. Schimbarea e valabilă doar până reîncarci pagina.', 'Could not save your profile in this browser. Changes will be lost on reload.')}</p>}
        {partner && <div hidden={Boolean(offer)}><Deal readOnly={preview} brief={tidyBrief(brief)} partner={catalogDisplay(partner, locale)} onBack={() => setPartner(null)} onOffer={setOffer} /></div>}
        {offer && !preview && <OfferComposer draft={offer} onBack={() => setOffer(null)} />}
        {planning !== null && <div hidden={!planning}>
          <StrategyPlanner brief={brief} market={market} close={() => setPlanning(false)} />
        </div>}
        {!planning && !partner && (pending && live ? <LiveLoading kind={brief.targetKind} market={market} />
          : discovery ? <Shortlist invitations={invitations} onNext={submit} error={error} liveAvailable={liveAvailable} preview={preview} batch={batch} discovery={discovery} onChange={(data, index) => { setSelectedIndex(index); setDiscovery(data) }} brief={tidyBrief(brief)} market={market} startedAt={selectedIndex} onSelect={(candidate, index) => { setSelectedIndex(index); setPartner(candidate) }} onEdit={() => { batch.reset(); setError(null); setDiscovery(null) }} />
          : <DiscoveryForm compare={() => setPlanning(true)} profile={profile} applyProfile={() => profile && applyProfile(profile)} liveAvailable={liveAvailable} live={live} source={source} market={market} selectMarket={selectMarket} brief={brief} update={update} submit={submit} pending={pending || batch.pending} error={error} login={login} rememberBrief={rememberBrief} />)}
        {!planning && !discovery && !pending && <BatchResearch state={batch} />}
      </div>
      {visitedConnect && <div hidden={tab !== 'connect'}>
        <ConnectView contact={invitations.contact} visible={tab === 'connect'} authenticated={session?.mode === 'user' && !login && !preview} resume={resume} />
      </div>}
      <div hidden={tab !== 'profile' && !welcome}>
        <ProfileView profile={profile} storageFailed={storageFailed} welcome={welcome} onSkip={dismissWelcome} onSave={saveProfile}
          showMail={tab === 'profile' && !login && !preview} resume={resume} />
      </div>
      <PartnerTabs current={tab} />
    </div>
  )
}

export default function Discover() {
  const { t } = useLocale()
  const [hash, setHash] = useState(() => window.location.hash)
  const [visitedConnect, setVisitedConnect] = useState(hash === '#connect')
  const route = routeFromHash(hash)
  const [session, setSession] = useState<SessionCapabilities | null | undefined>(undefined)
  useEffect(() => {
    const refresh = () => {
      setHash(window.location.hash)
      if (window.location.hash === '#connect') setVisitedConnect(true)
    }
    window.addEventListener('hashchange', refresh)
    return () => window.removeEventListener('hashchange', refresh)
  }, [])
  useEffect(() => {
    if (STATIC_PREVIEW) return
    const controller = new AbortController()
    void fetch('/api/v1/session', { signal: controller.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(data => {
        if (!controller.signal.aborted) setSession(
          data && ['login', 'demo', 'user'].includes(data.mode) ? data as SessionCapabilities : null
        )
      })
      .catch(() => { if (!controller.signal.aborted) setSession(null) })
    return () => controller.abort()
  }, [])
  const legacy = !STATIC_PREVIEW && new URLSearchParams(window.location.search).get('legacy') === '1'
  const pilot = session?.readOnly === true
  if (STATIC_PREVIEW && route) return <Frame><section className="nb-empty"><h1>{t('Link indisponibil în preview', 'Link unavailable in preview')}</h1><p>{t('Ofertele private se deschid doar în aplicația conectată, nu pe GitHub Pages.', 'Private offers open only in the connected app, not on GitHub Pages.')}</p><a className="nb-button" href="./">{t('Deschide catalogul', 'Open catalog')}</a></section></Frame>
  if (route || legacy) {
    if (session === undefined) return <Frame><p role="status">{t('Verificăm accesul…', 'Checking access…')}</p></Frame>
    if (!session || pilot || session.preview === true) return <Frame pilot={pilot}><section className="nb-empty"><h1>{t('Link indisponibil', 'Link unavailable')}</h1><p>{t('Ofertele private și versiunea anterioară sunt dezactivate în această sesiune.', 'Private offers and the previous version are disabled in this session.')}</p><a className="nb-button" href="./">{t('Deschide catalogul', 'Open catalog')}</a></section></Frame>
    if (route?.name === 'offer') return <Frame privateMode><OfferRecipient key={route.token} token={route.token} /></Frame>
    if (route?.name === 'manage') return <Frame privateMode><OfferOwner key={route.token} ownerToken={route.token} /></Frame>
    if (legacy) return <Suspense fallback={<p role="status">{t('Se deschide versiunea anterioară…', 'Opening the previous version…')}</p>}><Legacy /></Suspense>
  }
  const tab = hash === '#connect' ? 'connect' : hash === '#profile' ? 'profile' : 'discover'
  return <Frame pilot={pilot}><ConnectDirectory enabled={!STATIC_PREVIEW && session?.mode === 'user' && !session.preview && !pilot}><Workflow visitedConnect={visitedConnect} session={session} tab={tab} landing={!hash || hash === '#discover'} /></ConnectDirectory></Frame>
}
