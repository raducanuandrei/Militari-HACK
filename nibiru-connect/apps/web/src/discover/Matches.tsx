import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, CircleAlert, Columns2, GalleryHorizontal, Globe, List, Search, X } from 'lucide-react'
import { requestSignal } from '../requestSignal'
import { catalogDisplay, displayCredit } from './catalogDisplay'
import { buildArtistResearch, compareArtistResearch, type ArtistResearchBrief } from './artistResearch'
import { ContextualResearch, DiscoverActionSlot, LiveArtistIdea, ResearchComparison, ShortlistStatus } from './ContextualResearch'
import { artistTypes, asDiscovery, interestsByKind } from './matchData'
import type { Partner } from './matchData'
import { categories, feeLabel, goals, pick, request } from './model'
import type { Directory, Language, Pair, PrivateProfile, ProfileData } from './model'
import { asFestivalIntent, type FestivalIntent } from './festivalIntent'
import { optionLabel } from './options'
import { GroundedResearch, ResearchSources } from './GroundedResearch'
import { asResearch, type ResearchData, type ResearchPayload } from './researchData'
import { groundedCards } from './groundedCards'
import { PartnerResearch, ResearchInvitation } from './PartnerResearch'
import { accountRoles, cityLimit, objectives, objectivesFor, targetKeys, targetLabels, type AccountRole, type Objective, type Preferences, type Target } from '../personalization/model'
import { CollaborationEmail } from './CollaborationEmail'
import { matchDraft, type MatchFilters } from './collaborationDraft'
import { DemoConnect } from './DemoMember'
import { withDemo } from './demoData'
import { testOrigin } from './memberListings'
import { includePractice, type PracticeIdentity } from './practicePartners'
import { PartnerRoute } from './PartnerRoute'
import { MatchCarousel } from './MatchCarousel'
import { MatchExplanation } from './MatchExplanation'
import { explainPartner } from './explainMatch'
import { CatalogShortcut } from '../personalization/CatalogShortcut'
import { SaveFilterDefaults } from '../personalization/PreferenceEditor'

const markets = {
  RO: ['România', 'Romania'], GB: ['Regatul Unit', 'United Kingdom'], US: ['Statele Unite', 'United States'],
  FR: ['Franța', 'France'], DE: ['Germania', 'Germany'], NL: ['Țările de Jos', 'Netherlands'],
  ES: ['Spania', 'Spain'], IT: ['Italia', 'Italy'], BE: ['Belgia', 'Belgium'],
} satisfies Record<string, Pair>
type Market = keyof typeof markets
type Mode = 'catalog' | 'live'
type Failure = 'quota' | 'denied' | 'invalid' | 'missing' | 'unavailable' | 'samples' | 'qys'
const copy: Record<Failure, Pair> = {
  quota: ['Limita de căutări online a fost atinsă. Încearcă mai târziu sau folosește catalogul.', 'Online search limit reached. Try later or use the catalog.'],
  denied: ['Contul nu poate face această căutare.', 'This account cannot run this search.'],
  invalid: ['Verifică opțiunile din formular.', 'Check the options in the form.'],
  missing: ['Căutarea nu a fost confirmată. Încearcă din nou.', 'We couldn’t complete the search. Try again.'],
  unavailable: ['Căutarea online nu e activă pentru acest cont. Catalogul rămâne disponibil.', 'Online search isn’t enabled for this account. The catalog is still available.'],
  qys: ['QYS nu a putut finaliza analiza. Încearcă din nou sau caută în catalog.', 'QYS could not finish the analysis. Retry or search the catalog.'],
  samples: ['Nu am putut încărca lista din catalog. Vezi doar profilurile Demo.', 'The catalog could not be loaded. Only demo profiles are shown.'],
}
// An account that skipped onboarding can still search. These are non-personalized, role-specific starting points.
const baseGoals: Record<Target, [goal: string, label: Pair][]> = {
  brand: [[goals[0][0], ['Campanie comună', 'Joint campaign']], [goals[2][0], ['Sponsorizare sau finanțare', 'Sponsorship or funding']], [goals[3][0], ['Produse sau servicii', 'Products or services']]],
  artist: [[goals[0][0], ['Concert sau apariție live', 'Concert or live appearance']], [goals[1][0], ['Atragerea unui public nou', 'Reach a new audience']], [goals[3][0], ['Colaborare creativă', 'Creative collaboration']]],
  creator: [[goals[0][0], ['Campanie de promovare', 'Awareness campaign']], [goals[1][0], ['Vânzări sau înscrieri', 'Sales or sign-ups']], [goals[3][0], ['Producție de conținut', 'Content production']]],
  festival: [[goals[0][0], ['Vizibilitate la festival', 'Visibility at a festival']], [goals[3][0], ['Program sau producție', 'Programme or production']]],
}
const t = pick

type MatchesProps = {
  guest?: boolean
  onPractice: (demo: PracticeIdentity) => void
  briefOutlet?: HTMLElement | null
  onConversation?: (threadId: string) => void
  auth: boolean; lang: Language; preferences?: Preferences | null; savePreferences?: (value: Preferences) => Promise<void>
  onFestivalCatalog: (category: string, city: string, intent: FestivalIntent) => void
}

// Public searches never include cookies. Check availability just once per
// page, even when changing tabs; QYS itself runs only on explicit request.
let qysStatus: Promise<boolean> | undefined
function checkQys() {
  return qysStatus ??= fetch('/api/v1/partners/qys/status', {
    credentials: 'omit', cache: 'no-store', redirect: 'error', signal: requestSignal(6000),
  }).then(async response => response.ok && (await response.json())?.available === true).catch(() => false)
}

async function guestSearch(path: 'public-catalog' | 'qys', filters: object, signal: AbortSignal): Promise<unknown> {
  const response = await fetch('/api/v1/partners/' + path, {
    method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error', signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(filters),
  })
  if (!response.ok) throw new Error(String(response.status))
  return response.json()
}

export function Matches(props: MatchesProps) {
  const auth = props.auth && !props.guest
  const [profile, setProfile] = useState<PrivateProfile | null>()
  useEffect(() => {
    if (!auth || props.preferences) return
    const controller = new AbortController()
    void request<ProfileData>('account-profile', undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setProfile(result.profile)
    }).catch(() => { if (!controller.signal.aborted) setProfile(null) })
    return () => controller.abort()
  }, [auth, props.preferences])
  if (auth && !props.preferences && profile === undefined)
    return <p role="status">{t(props.lang, ['Se încarcă preferințele de căutare…', 'Loading search preferences…'])}</p>
  return <MatchFiltersPanel {...props} auth={auth} profile={auth ? profile : undefined} />
}

function MatchFiltersPanel({ auth, guest = false, lang, preferences, savePreferences, onFestivalCatalog, onConversation, onPractice, briefOutlet, profile }:
  MatchesProps & { profile?: PrivateProfile | null }) {
  const canBrowse = auth || guest
  const objective = preferences && objectives[preferences.intent]
  const [mode, setMode] = useState<Mode>('catalog')
  const defaultTarget = profile?.role === 'creator' || profile?.role === 'artist' ? 'brand' : 'artist'
  const [target, setTarget] = useState<Target>(objective?.target ?? defaultTarget)
  const [requesterRole, setRequesterRole] = useState<AccountRole | ''>(preferences?.role ?? profile?.role ?? '')
  const [intent, setIntent] = useState<Objective | ''>(preferences?.intent ?? '')
  const festivalTarget = target === 'festival'
  const role = festivalTarget ? 'artist' : target
  const allowedIntents = requesterRole ? objectivesFor(requesterRole, target) : []
  const [category, setCategory] = useState(preferences?.category ?? profile?.category ?? '')
  const [city, setCity] = useState(preferences?.city ?? '')
  const [fallbackGoal, setFallbackGoal] = useState(baseGoals[target][0][0])
  const profileGoal = profile?.role === requesterRole ? profile?.goal ?? '' : ''
  const goal = intent ? objectives[intent].goal : requesterRole ? profileGoal : fallbackGoal
  const [genre, setGenre] = useState('')
  const [artistType, setArtistType] = useState('')
  const [market, setMarket] = useState<Market>('RO')
  const [online, setOnline] = useState<boolean>()
  const [grounded, setGrounded] = useState(false)
  const [qysAvailable, setQysAvailable] = useState<boolean>()
  const [qysActive, setQysActive] = useState(false)
  useEffect(() => {
    if (!guest) return
    let mounted = true
    void checkQys().then(available => { if (mounted) setQysAvailable(available) })
    return () => { mounted = false }
  }, [guest])
  const [cards, setCards] = useState(true)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Failure>()
  const [matches, setRows] = useState<Partner[]>()
  const [webResult, setWebResult] = useState<{ lang: Language; result: ResearchData; cards?: Partner[] }>()
  const web = webResult?.lang === lang ? webResult : undefined
  const rows = webResult ? web?.cards : matches
  const [hasMore, setHasMore] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const [compare, setCompare] = useState<string[]>([])
  const [compareOpen, setCompareOpen] = useState(false)
  const [drawer, setDrawer] = useState(false)
  const [publicSender, setPublicSender] = useState<string>()
  const results = useRef<HTMLElement>(null)
  const source = useRef<HTMLElement>(null)
  const report = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (drawer) report.current?.querySelector<HTMLButtonElement>('.sd-drawer-close')?.focus()
  }, [drawer])
  const active = useRef<AbortController>(null)
  const selected = rows?.find(row => row.id === selectedId) ?? rows?.[0]
  const reportBelow = !!selected?.grounded && cards
  const compareRows = rows?.filter(row => compare.includes(row.id)) ?? []
  const comparing = compareOpen && compareRows.length >= 2
  // The reader scrolls independently on laptops. Never show the end of one
  // partner's report as the beginning of another, or move the outer page on swipe.
  const readerKey = comparing ? compare.join('|') : selected?.id
  useLayoutEffect(() => { report.current?.scrollTo({ top: 0 }) }, [readerKey])
  const filters: MatchFilters = { role, goal, category, genre, requesterRole: requesterRole || undefined, intent: intent || undefined }
  const fallbackResearchIntent = target === 'artist' && !requesterRole
    ? goal === goals[0][0] ? 'event_artists'
      : goal === goals[1][0] ? 'reach_new_audience'
        : goal === goals[3][0] ? 'artist_feature' : undefined
    : undefined
  const researchBrief: ArtistResearchBrief = {
    requesterRole: requesterRole || undefined, intent: intent || fallbackResearchIntent, goal, genre,
    artistType, city: mode === 'catalog' ? city : '', targetRole: target,
  }
  // Do not forward free-form profile fields, location notes, budget or messages.
  const webQuery = {
    title: 'SYNQ', category, goal, targetKind: role, genres: genre ? [genre] : [], artistType: role === 'artist' ? artistType : '',
    market: mode === 'live' ? market : 'RO', requesterRole: requesterRole || undefined, language: lang,
  }
  const queryKey = JSON.stringify([webQuery, intent, mode, city])
  const comparison = role === 'artist' && comparing && !compareRows.some(row => row.demo || row.grounded) ? compareArtistResearch(compareRows, researchBrief, lang) : null
  useEffect(() => {
    if (!auth) return () => active.current?.abort()
    const controller = new AbortController()
    void request<Directory>('connect/directory', undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setPublicSender(result.member?.name)
    }).catch(() => { /* An unpublished name is left for the user to fill in. */ })
    void fetch('/api/v1/session', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal }).then(async response => {
      const session = response.ok ? await response.json() : null
      if (!controller.signal.aborted) {
        setOnline(session?.mode === 'user' && session?.liveResearchAvailable === true)
        setGrounded(session?.mode === 'user' && session?.groundedResearchAvailable === true)
      }
    }).catch(() => { if (!controller.signal.aborted) { setOnline(false); setGrounded(false) } })
    return () => { controller.abort(); active.current?.abort() }
  }, [auth])
  const clear = () => {
    active.current?.abort()
    active.current = null
    setQysActive(false); setWebResult(undefined); setRows(undefined); setHasMore(false); setSelectedId(undefined); setCompare([]); setCompareOpen(false); setDrawer(false); setPending(false); setError(undefined)
  }
  function showReport(element: HTMLElement) {
    source.current = element
    report.current?.scrollTo({ top: 0 })
    if (!reportBelow && window.matchMedia('(min-width:731px) and (max-width:1180px)').matches) {
      setDrawer(true)
    } else {
      requestAnimationFrame(() => {
        if (source.current !== element || !element.isConnected) return
        report.current?.focus({ preventScroll: true })
        if (reportBelow || window.matchMedia('(max-width:730px)').matches) {
          report.current?.scrollIntoView({ block: 'start' })
        }
      })
    }
  }
  function close() {
    setDrawer(false)
    // Switching to list view or clearing the comparison can remove the opener.
    requestAnimationFrame(() => {
      const opener = source.current
      const target = opener?.isConnected && !opener.matches(':disabled') ? opener
        : report.current?.closest('.sd-grid')?.querySelector<HTMLElement>('.sd-slide-photo, .sd-match-row .sd-row[aria-pressed=true]')
      target?.focus({ preventScroll: true })
      target?.scrollIntoView({ block: 'nearest' })
    })
  }
  function clearComparison() { setCompare([]); setCompareOpen(false); close() }
  function openReport(row: Partner, element: HTMLElement) {
    setSelectedId(row.id)
    setCompareOpen(false)
    showReport(element)
  }
  function openComparison(element: HTMLElement) {
    setCompareOpen(true)
    showReport(element)
  }
  function compareControl(row: Partner) {
    return <label className="sd-compare-check"><input type="checkbox" aria-label={t(lang, [`Compară ${row.name}`, `Compare ${row.name}`])} checked={compare.includes(row.id)} disabled={compare.length >= 3 && !compare.includes(row.id)} onChange={event => {
      const enabled = event.target.checked
      setCompare(previous => enabled ? [...previous, row.id].slice(0, 3) : previous.filter(id => id !== row.id))
      if (enabled && compare.length >= 1) openComparison(event.currentTarget)
    }}/><span>{t(lang, ['Compară', 'Compare'])}</span></label>
  }
  function submitSearch(event: FormEvent) {
    event.preventDefault()
    void search()
  }
  async function search(append = false, engine: 'default' | 'google' | 'qys' = 'default') {
    const google = engine === 'google'
    const qys = engine === 'qys'
    if (!canBrowse || (!auth && (mode !== 'catalog' || google)) || !goal || active.current) return
    if (qys && (!guest || !qysAvailable || festivalTarget || append)) return
    if (festivalTarget) {
      onFestivalCatalog(category, city.trim(), asFestivalIntent(intent) ?? (goal === goals[3][0] ? 'catalog_production' : 'catalog_visibility'))
      return
    }
    if (google && (mode !== 'live' || !grounded || !category)) return
    if (mode === 'live' && (!google && online !== true || !category)) return
    const existing = append && mode === 'catalog' && hasMore ? rows : undefined
    if (append && !existing) return
    if (!existing) clear()
    else setError(undefined)
    if (qys) {
      setQysActive(true)
      results.current?.focus({ preventScroll: true })
      results.current?.scrollIntoView({ block: 'nearest' })
    }
    const previousCatalog = existing?.filter(row => !row.demo)
    const controller = new AbortController()
    const deadline = window.setTimeout(() => controller.abort(), qys || mode === 'live' ? 55000 : 10000)
    active.current = controller
    setPending(true)
    try {
      if (google || qys) {
        // Never spread a private brief, sender, name, city or free-form notes into QYS.
        const response = qys
          ? await guestSearch('qys', {
            category: category || 'Oricare', goal, targetKind: role, market: 'RO', language: lang,
            requesterRole: requesterRole || undefined, genres: genre ? [genre] : undefined,
            artistType: role === 'artist' && artistType ? artistType : undefined,
          }, controller.signal) as ResearchPayload
          : await request<ResearchPayload>('research', { ...webQuery, webResearch: true, structured: true }, controller.signal)
        if (active.current !== controller) return
        const result = asResearch(response, qys ? 'qys' : 'google')
        const partners = response.cards == null ? undefined : groundedCards(response.cards, result.sources, role, lang)
        if (response.cards != null && (!Array.isArray(response.cards) || response.cards.length > 0 && !partners?.length)) throw new Error('Invalid public report')
        setWebResult({ lang, result, cards: partners })
        return
      }
      const searchFilters = {
        category: category || 'Oricare', goal, targetKind: role, genres: genre ? [genre] : [],
        artistType: role === 'artist' ? artistType : '', city: mode === 'catalog' ? city.trim() : '',
        ...(previousCatalog ? { excludeIds: previousCatalog.map(row => row.id) } : {}),
      }
      const sourceData = asDiscovery(guest
        ? await guestSearch('public-catalog', searchFilters, controller.signal)
        : await request(mode === 'live' ? 'live' : 'discover', {
          ...searchFilters, title: 'SYNQ', market: mode === 'live' ? market : 'RO', webResearch: mode === 'live',
        }, controller.signal), existing)
      if (sourceData.mode !== mode) throw new Error('Unexpected search mode')
      const batch = [...sourceData.partners, ...sourceData.reserve]
      const merged = existing || mode !== 'catalog' ? [...(existing ?? []), ...batch]
        : !guest && testOrigin() ? (auth ? await withDemo(batch, target, lang, controller.signal) : batch)
        : includePractice(batch, target, lang, requesterRole || undefined, artistType, genre)
      if (active.current === controller) {
        setRows(merged)
        setHasMore(batch.length > 0 && (previousCatalog?.length ?? 0) + batch.length <= 100 && sourceData.hasMore)
      }
    } catch (failure) {
      if (qys) {
        if (active.current === controller) setError(failure instanceof Error && failure.message === '429' ? 'quota' : 'qys')
        return
      }
      if (guest && !append && active.current === controller) {
        setRows(includePractice([], target, lang, requesterRole || undefined, artistType, genre))
        setError('samples')
        return
      }
      const status = failure instanceof Error ? failure.message : ''
      if (active.current === controller) setError(status === '429' ? 'quota' : status === '401' || status === '403' ? 'denied'
        : status === '422' ? 'invalid' : status === '503' && mode === 'live' ? 'unavailable' : 'missing')
    } finally {
      clearTimeout(deadline)
      if (active.current === controller) { active.current = null; setPending(false) }
    }
  }
  const primaryFilters = <div className="sd-stack">
    <label>{t(lang, ['Rolul partenerului', 'Partner role'])}<select aria-label={t(lang, ['Rolul partenerului', 'Partner role'])} value={target} onChange={event => {
            const next = event.target.value as Target
            clear(); setTarget(next); setIntent(next === objective?.target ? preferences?.intent ?? '' : ''); setFallbackGoal(baseGoals[next][0][0]); setGenre(''); setArtistType('')
          }}>
            {targetKeys.map(value => <option value={value} key={value}>{t(lang, targetLabels[value])}</option>)}
          </select></label>
          {festivalTarget && <p className="sd-note">{t(lang, ['Festivalurile sunt în catalogul documentat, nu în căutarea de membri sau online.', 'Festivals are in the documented catalog, not in member or online search.'])}</p>}
          <label>{t(lang, ['Obiectiv', 'Goal'])}{requesterRole
            ? <select aria-label={t(lang, ['Obiectiv', 'Goal'])} required={!profileGoal} value={intent} onChange={event => { clear(); setIntent(event.target.value as Objective | '') }}>
              <option value="">{profileGoal ? t(lang, goals.find(([key]) => key === profileGoal) ?? [profileGoal, profileGoal]) : t(lang, ['Alege un obiectiv', 'Choose a goal'])}</option>
              {allowedIntents.map(value => <option value={value} key={value}>{t(lang, objectives[value].label)}</option>)}
            </select>
            : <select aria-label={t(lang, ['Obiectiv', 'Goal'])} value={fallbackGoal} onChange={event => { clear(); setFallbackGoal(event.target.value) }}>
              {baseGoals[target].map(([value, label]) => <option value={value} key={value}>{t(lang, label)}</option>)}
            </select>}
          </label>
  </div>
  return <section aria-label={t(lang, ['Potriviri', 'Matches'])}>
    {briefOutlet && canBrowse && mode === 'catalog' && !festivalTarget && preferences && preferences.intent === intent
      && target === objective?.target && category === preferences.category && city.trim() === preferences.city && !artistType && !genre
      && <CatalogShortcut outlet={briefOutlet} language={lang} target={target} results={results}
        submitted={!!rows && !qysActive} pending={pending} start={() => void search()} />}
    {!guest && <div className="sd-modes" aria-label={t(lang, ['Mod de căutare', 'Search mode'])}>
      {(['catalog', 'live'] as Mode[]).map(value => <button key={value} type="button" aria-pressed={mode === value} onClick={() => { if (mode !== value) { clear(); setMode(value) } }}>
        {value === 'catalog' ? t(lang, ['Catalog local', 'Local catalog']) : t(lang, ['Căutare online', 'Online search'])}</button>)}
    </div>}
    <div className={'sd-grid' + (reportBelow ? ' sd-grid-research' : '')}>
      <aside className="sd-panel sd-filters">
        <h2>{t(lang, ['Filtre pentru potriviri', 'Match filters'])}</h2>
        <form className="sd-stack" onSubmit={submitSearch}>
          {!preferences && !profile?.role && <label>{t(lang, ['Cauți ca', 'Searching as'])}<select aria-label={t(lang, ['Cauți ca', 'Searching as'])} value={requesterRole} onChange={event => {
            clear(); setRequesterRole(event.target.value as AccountRole | ''); setIntent('')
          }}>
            <option value="">{t(lang, ['Niciun rol selectat', 'No role selected'])}</option>
            {targetKeys.map(value => <option value={value} key={value}>{t(lang, accountRoles[value])}</option>)}
          </select></label>}
          {(preferences || profile) && <p className="sd-note sd-filter-context">
            <b>{preferences ? t(lang, ['Din preferințele salvate', 'From your saved preferences']) : t(lang, ['Din profilul tău', 'From your profile'])}</b>
            {requesterRole && ' · ' + t(lang, accountRoles[requesterRole])}
            {preferences && ' · ' + t(lang, targetLabels[target])}
            {preferences && intent && ' · ' + t(lang, objectives[intent].label)}
          </p>}
          {!preferences && primaryFilters}

          <details className="sd-more-filters" open={mode === 'live' && !category && !!(online || grounded) || undefined}>
            <summary>{preferences ? t(lang, ['Modifică filtrele', 'Edit search filters']) : t(lang, ['Filtre opționale', 'Optional filters'])}</summary>
            <div className="sd-stack">
              {preferences && primaryFilters}

          <label>{t(lang, ['Domeniu', 'Industry'])}<select value={category} onChange={event => { clear(); setCategory(event.target.value) }}>
            <option value="">{t(lang, mode === 'catalog' || festivalTarget ? ['Oricare', 'Any'] : ['Alege o nișă', 'Choose an industry'])}</option>
            {categories.map(pair => <option value={pair[0]} key={pair[0]}>{t(lang, pair)}</option>)}
          </select></label>
          {!festivalTarget && <label>{t(lang, role === 'artist' ? ['Gen', 'Genre'] : role === 'creator' ? ['Format', 'Format'] : ['Interes', 'Interest'])}
            <select value={genre} onChange={event => { clear(); setGenre(event.target.value) }}>
              <option value="">{t(lang, ['Oricare', 'Any'])}</option>
              {interestsByKind[role].map(value => <option value={value} key={value}>{optionLabel(lang, value)}</option>)}
            </select></label>}
          {!festivalTarget && role === 'artist' && <label>{t(lang, ['Tip de artist', 'Artist type'])}<select value={artistType} onChange={event => { clear(); setArtistType(event.target.value) }}>
            {artistTypes.map(value => <option value={value.value} key={value.value}>{optionLabel(lang, value.label)}</option>)}
          </select></label>}
          {mode === 'live' && !festivalTarget && <label>{t(lang, ['Piață', 'Market'])}<select value={market} onChange={event => { clear(); setMarket(event.target.value as Market) }}>
            {(Object.keys(markets) as Market[]).map(value => <option value={value} key={value}>{t(lang, markets[value])}</option>)}
          </select></label>}
          {(mode === 'catalog' || festivalTarget) && <label>{t(lang, ['Oraș preferat', 'Preferred city'])}
            <input maxLength={cityLimit} value={city} onChange={event => { clear(); setCity(event.target.value) }} />
          </label>}
            </div>
          </details>
          {guest && !festivalTarget && <>
            <button type="button" className="sd-action" onClick={() => void search(false, 'qys')}
              disabled={pending || !goal || !qysAvailable} aria-describedby="synq-qys-note">
              <Globe size={16} aria-hidden />{t(lang, ['Caută cu QYS', 'Search with QYS'])}
            </button>
            <p className="sd-note" id="synq-qys-note">{t(lang, qysAvailable === false
              ? ['QYS nu este disponibil momentan. Poți căuta în catalog.', 'QYS is temporarily unavailable. You can search the catalog.']
              : ['Analiză AI pe surse documentate · România', 'AI analysis of documented sources · Romania'])}</p>
          </>}
          {mode === 'live' && !festivalTarget && auth && grounded && <>
            <p className="sd-note">{t(lang, ['Gemini · Google Search pentru profesioniști 18+. Căutarea poate genera costuri API.', 'Gemini · Google Search for professionals aged 18+. API charges may apply.'])}</p>
            <button type="button" className="sd-action sd-primary" onClick={() => void search(false, 'google')} disabled={pending || !goal || !category}>
              <Globe size={16} aria-hidden />{t(lang, ['Caută parteneri prin Google Search', 'Find partners with Google Search'])}
            </button>
          </>}
          {(!grounded || mode !== 'live' || online || festivalTarget) && <button type="submit" className={'sd-action' + (mode === 'live' && grounded && !festivalTarget ? '' : ' sd-primary')} disabled={pending || !canBrowse || !goal || (!festivalTarget && mode === 'live' && (online !== true || !category))}><Search size={16} aria-hidden />{t(lang, festivalTarget ? ['Caută în catalogul de festivaluri', 'Search the festival catalog'] : mode === 'live' && grounded ? ['Caută pe Wikidata', 'Find on Wikidata'] : ['Caută potriviri', 'Find matches'])}</button>}
        </form>
        {mode === 'catalog' && preferences && savePreferences && objective?.target === target && preferences.intent === intent
          && <SaveFilterDefaults language={lang} initial={preferences} category={category} city={city} save={savePreferences} />}
        {!festivalTarget && <p className="sd-note">{mode === 'catalog' ? t(lang, ['Catalogul românesc arată precedente, nu disponibilitate ori tarife confirmate.', 'The Romanian catalog shows precedents, not confirmed availability or rates.'])
          : t(lang, ['Filtrele pot fi folosite pentru cercetare online. Bugetul privat și mesajele rămân în SYNQ.', 'Online research can use your filters. Your private budget and messages stay in SYNQ.'])}</p>}
      </aside>
      <section ref={results} tabIndex={-1} className="sd-panel sd-results" aria-label={t(lang, ['Rezultate', 'Results'])}>
        <div className="sd-title-line">
          <h2>{t(lang, ['Rezultate', 'Results'])} <span className="sd-tag">{rows?.length ?? '–'}</span></h2>
          {!!rows?.length && <div className="sd-view-switch" role="group" aria-label={t(lang, ['Afișare', 'View'])}>
            <button type="button" aria-label={t(lang, ['Carduri', 'Cards'])} aria-pressed={cards} onClick={() => setCards(true)}><GalleryHorizontal size={18} aria-hidden /></button>
            <button type="button" aria-label={t(lang, ['Listă', 'List'])} aria-pressed={!cards} onClick={() => setCards(false)}><List size={18} aria-hidden /></button>
          </div>}
        </div>
        {mode === 'live' && !festivalTarget && online === false && !grounded && <p role="status">{t(lang, copy.unavailable)}</p>}
        {mode === 'live' && !festivalTarget && auth && online === undefined && <p role="status">{t(lang, ['Verificăm accesul la căutarea online…', 'Checking online search access…'])}</p>}
        {!canBrowse && <p>{t(lang, ['Intră în cont pentru a căuta.', 'Sign in to search.'])}</p>}
        {pending && !rows && <div className="sd-slide-loading" aria-hidden />}
        {pending && <p role="status">{t(lang, qysActive
          ? ['QYS analizează potrivirile…', 'QYS is analysing matches…']
          : ['Se caută potriviri…', 'Finding matches…'])}</p>}
        {error && <p role="alert">{t(lang, copy[error])}</p>}
        {qysActive && error && <button type="button" className="sd-action" onClick={() => void search()}>
          {t(lang, ['Caută în catalog', 'Search the catalog'])}
        </button>}
        {!rows && !webResult && !pending && !error && mode === 'catalog' && canBrowse && <p className="sd-note">{t(lang, goal ? ['Pornește căutarea cu opțiunile de mai sus.', 'Start the search with the options above.'] : ['Alege un obiectiv ca să cauți în catalog.', 'Choose a goal to search the catalog.'])}</p>}
        {webResult && !web && <p role="status">{t(lang, ['Caută din nou pentru un raport în română.', 'Search again for an English report.'])}</p>}
        {web && (qysActive ? <>
          <p className="sd-overline">QYS · {t(lang, ['Analiză AI pe surse documentate', 'AI analysis of documented sources'])}</p>
          {!web.cards?.length && <p role="status">{t(lang, ['QYS nu a găsit potriviri documentate pentru aceste filtre.', 'QYS found no documented matches for these filters.'])}</p>}
        </> : <ResearchSources result={web.result} cards={!!web.cards?.length} />)}
        {!web && rows?.length === 0 && <p role="status">{t(lang, ['Nu am găsit potriviri cu aceste filtre.', 'No matches for these filters.'])}</p>}
        {!!rows && rows.length >= 2 && <div className="sd-shortlist-bar">
          <ShortlistStatus lang={lang} names={compareRows.map(row => row.name)} />
          {compareRows.length >= 2 && <button type="button" className="sd-action" onClick={event => openComparison(event.currentTarget)}>
            <Columns2 size={16} aria-hidden />{t(lang, ['Vezi comparația', 'View comparison'])}
          </button>}
        </div>}
        {cards && rows && selected && <MatchCarousel rows={rows} selected={selected} lang={lang} brief={researchBrief} filters={filters}
          onSelect={setSelectedId} onPractice={onPractice} onReport={element => openReport(selected, element)} compare={rows.length >= 2 && compareControl(selected)} />}
        {!cards && rows?.map(raw => {
          const row = catalogDisplay(raw, lang, filters)
          return <div key={row.id} className="sd-result-item sd-match-row">
            <button type="button" className="sd-row" aria-pressed={selected?.id === row.id} onClick={event => openReport(row, event.currentTarget)}>
              <MatchAvatar partner={row}/><span><b>{row.name}</b><small>{row.category}</small><PartnerRoute route={row.demo ? 'sandbox' : 'external'} lang={lang} /></span><ArrowRight size={16} aria-hidden />
            </button>
            {compareControl(row)}
            <MatchExplanation lang={lang} name={row.name} explanation={explainPartner(row, filters, lang)} mode="result" />
          </div>
        })}
        {hasMore && mode === 'catalog' && <button type="button" className="sd-action" onClick={() => void search(true)} disabled={pending}>
          {t(lang, ['Arată mai multe rezultate', 'Show more results'])}
        </button>}
      </section>
      <aside ref={report} className={'sd-panel sd-report sd-match-report' + (drawer ? ' sd-report-open' : '')} aria-label={t(lang, ['Raportul partenerului', 'Partner report'])} tabIndex={-1} onKeyDown={event => {
        if (event.key === 'Escape') close()
      }}>
        {selected && <div className="sd-report-nav">
          <button type="button" className="sd-action sd-drawer-close" onClick={close}><X size={17} aria-hidden />{t(lang, ['Închide detaliile', 'Close details'])}</button>
          <button type="button" className="sd-action sd-back" onClick={close}><ArrowLeft size={17} aria-hidden />{t(lang, ['Înapoi la rezultate', 'Back to results'])}</button>
        </div>}
        {comparing ? <div className="sd-stack">
          <div className="sd-title-line"><h2>{t(lang, ['Comparație', 'Comparison'])}</h2><button className="sd-action" onClick={clearComparison}>{t(lang, ['Golește', 'Clear'])}</button></div>
          {comparison && <ResearchComparison comparison={comparison} lang={lang} />}
          {compareRows.map(row => <MatchReport qys={qysActive} key={row.id} raw={row} lang={lang} brief={researchBrief} filters={filters} publicSender={publicSender} compact />)}
        </div> : selected ? <>
          <MatchReport qys={qysActive} auth={auth} onPractice={onPractice} raw={selected} lang={lang} brief={researchBrief} filters={filters} publicSender={publicSender} onConversation={onConversation} />
          {!guest && mode === 'catalog' && !selected.demo && category &&
            <GroundedResearch key={queryKey + selected.id} lang={lang} enabled={grounded} payload={{ ...webQuery, partnerName: selected.name }} />}
        </> : <p className="sd-note">{t(lang, ['Alege un rezultat pentru raport și surse.', 'Select a result to see its report and sources.'])}</p>}
      </aside>
    </div>
  </section>
}
function MatchAvatar({ partner }: { partner: Partner }) {
  return partner.portrait ? <img className="sd-avatar" src={partner.portrait.url} alt="" referrerPolicy="no-referrer" loading="lazy" width={46} height={46}/>
    : <span className="sd-avatar" aria-hidden>{partner.name[0]}</span>
}
function MatchReport({ qys, auth, raw, lang, brief, filters, publicSender, compact, onConversation, onPractice }: { qys?: boolean; auth?: boolean; onPractice?: (demo: PracticeIdentity) => void; onConversation?: (threadId: string) => void; raw: Partner; lang: Language; brief: ArtistResearchBrief; filters: MatchFilters; publicSender?: string; compact?: boolean }) {
  const row = catalogDisplay(raw, lang, filters)
  if (row.grounded) return <PartnerResearch qys={qys} row={row} lang={lang} compact={compact} />
  if (row.demo) return <article className={compact ? 'sd-panel sd-stack' : 'sd-stack'}>
    <PartnerRoute route="sandbox" lang={lang} />
    <div><h2>{row.name}</h2><small>{row.category} · {feeLabel(lang, row.demo.member.feeCents)}</small></div>
    <p>{row.rationale}</p>
    <div className="sd-observation"><b>{t(lang, ['Avantaje', 'Strengths'])}</b>{row.pros.map(line => <p key={line}>{line}</p>)}</div>
    <div className="sd-observation sd-check"><b>{t(lang, ['De verificat', 'Trade-offs'])}</b>{row.cons.map(line => <p key={line}>{line}</p>)}</div>
    {!compact && onConversation && <DemoConnect onPractice={onPractice} key={row.id} partner={row} lang={lang} onConversation={onConversation} />}
  </article>
  const draft = !compact && !row.live ? matchDraft(raw, filters, lang, publicSender) : undefined
  const research = brief.targetRole === 'artist' ? buildArtistResearch(raw, brief, lang) : null
  return <article className={compact ? 'sd-panel sd-stack' : 'sd-stack'}>
    <header className="sd-partner-header">
      {row.portrait && !compact && <img className={'sd-avatar' + (row.portrait.logo ? ' sd-partner-logo' : '')} src={row.portrait.url} alt="" referrerPolicy="no-referrer" />}
      <div>
        <p className="sd-overline">{row.live ? t(lang, ['WIKIDATA · PROFIL PUBLIC', 'WIKIDATA · PUBLIC PROFILE']) : 'CATALOG · PRECEDENT'}</p>
        <h2>{row.name}</h2><small>{row.category}</small>
      </div>
      <PartnerRoute route="external" lang={lang} />
    </header>
    {row.portrait && !compact && <a className="sd-credit" href={row.portrait.creditUrl} target="_blank" rel="noreferrer">{displayCredit(row.portrait.credit, lang)}</a>}
    {row.catalogKey && row.fit != null && <details key={row.id} className="sd-catalog-score">
      <summary>{t(lang, ['Potrivire cu filtrele', 'Fit to filters'])} · {row.fit}/100</summary>
      <p className="sd-note">{t(lang, ['Scor orientativ pe baza precedentelor, nu o probabilitate de acceptare. Tariful și disponibilitatea se confirmă separat.', 'This score reflects past work, not the chance of a deal. Confirm rates and availability separately.'])}</p>
      {row.pros.length > 1 && <ul className="sd-research-list">{row.pros.slice(1).map(text => <li key={text}>{text}</li>)}</ul>}
    </details>}
    {research ? <>
      <ContextualResearch research={research} lang={lang} compact={compact} />
      {row.live && research.coverage === 'identity-only' && !compact
        && <LiveArtistIdea idea={row.activation} check={row.cons[0] ?? ""} lang={lang} />}
    </> : <>
      {row.live && lang === 'en' && <p className="sd-note">Notes provided in the original language.</p>}
      <MatchExplanation lang={lang} name={row.name} explanation={explainPartner(row, filters, lang)} mode={compact ? 'comparison' : 'report'} />
      <div className="sd-observation sd-check"><b><CircleAlert size={16} aria-hidden />{t(lang, ['Ce trebuie verificat', 'What to confirm'])}</b>{row.live && <p>{row.activation}</p>}{row.cons.length > 0 && <ul>{row.cons.map((line,i) => <li key={i}>{line}</li>)}</ul>}</div>
      <p className="sd-note">{t(lang, ['Tariful, disponibilitatea și aderarea la SYNQ nu sunt confirmate.', 'Rates, availability, and SYNQ membership are unconfirmed.'])}</p>
      <div className="sd-stack">{row.evidence.map(item => <a className="sd-link" href={item.url} key={item.url} target="_blank" rel="noreferrer">{item.title}<ArrowUpRight size={16} aria-hidden /></a>)}</div>
    </>}
    {!compact && <>
      {!draft && <ResearchInvitation lang={lang} />}
      {draft && <div className="sd-manual-draft"><CollaborationEmail key={row.id + lang} lang={lang} draft={draft} catalogKey={auth && raw.catalogKey === raw.id && !raw.demo && !raw.grounded ? raw.catalogKey : undefined} /></div>}
      <DiscoverActionSlot />
    </>}
  </article>
}
