import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowRight, ArrowUpRight, CircleAlert, Search, X } from 'lucide-react'
import { catalogDisplay, displayCredit } from './catalogDisplay'
import { buildArtistResearch, compareArtistResearch, type ArtistResearchBrief } from './artistResearch'
import { ContextualResearch, DiscoverActionSlot, LiveArtistIdea, ResearchComparison, ShortlistStatus } from './ContextualResearch'
import { artistTypes, asDiscovery, interestsByKind } from './matchData'
import type { Partner } from './matchData'
import { categories, goals, pick, request } from './model'
import type { Directory, Language, Pair } from './model'
import { asFestivalIntent, type FestivalIntent } from './festivalIntent'
import { optionLabel } from './options'
import { GroundedResearch } from './GroundedResearch'
import { accountRoles, cityLimit, objectives, objectivesFor, targetKeys, targetLabels, type AccountRole, type Objective, type Preferences, type Target } from '../personalization/model'
import { CollaborationEmail } from './CollaborationEmail'
import { matchDraft, type MatchFilters } from './collaborationDraft'
import { MatchExplanation } from './MatchExplanation'
import { explainPartner } from './explainMatch'
import { SaveFilterDefaults } from '../personalization/PreferenceEditor'

const markets = {
  RO: ['România', 'Romania'], GB: ['Regatul Unit', 'United Kingdom'], US: ['Statele Unite', 'United States'],
  FR: ['Franța', 'France'], DE: ['Germania', 'Germany'], NL: ['Țările de Jos', 'Netherlands'],
  ES: ['Spania', 'Spain'], IT: ['Italia', 'Italy'], BE: ['Belgia', 'Belgium'],
} satisfies Record<string, Pair>
type Market = keyof typeof markets
type Mode = 'catalog' | 'live'
type Failure = 'quota' | 'denied' | 'invalid' | 'missing' | 'unavailable'
const copy: Record<Failure, Pair> = {
  quota: ['Limita de căutări online a fost atinsă. Încearcă mai târziu sau folosește catalogul.', 'Online search limit reached. Try later or use the catalog.'],
  denied: ['Contul nu poate face această căutare.', 'This account cannot run this search.'],
  invalid: ['Verifică opțiunile din formular.', 'Check the options in the form.'],
  missing: ['Căutarea nu a fost confirmată. Încearcă din nou.', 'We couldn’t complete the search. Try again.'],
  unavailable: ['Căutarea online nu e activă pentru acest cont. Catalogul rămâne disponibil.', 'Online search isn’t enabled for this account. The catalog is still available.'],
}
// An account that skipped onboarding can still search. These are non-personalized, role-specific starting points.
const baseGoals: Record<Target, [goal: string, label: Pair][]> = {
  brand: [[goals[0][0], ['Campanie comună', 'Joint campaign']], [goals[2][0], ['Sponsorizare sau finanțare', 'Sponsorship or funding']], [goals[3][0], ['Produse sau servicii', 'Products or services']]],
  artist: [[goals[0][0], ['Concert sau apariție live', 'Concert or live appearance']], [goals[1][0], ['Atragerea unui public nou', 'Reach a new audience']], [goals[3][0], ['Colaborare creativă', 'Creative collaboration']]],
  creator: [[goals[0][0], ['Campanie de promovare', 'Awareness campaign']], [goals[1][0], ['Vânzări sau înscrieri', 'Sales or sign-ups']], [goals[3][0], ['Producție de conținut', 'Content production']]],
  festival: [[goals[0][0], ['Vizibilitate la festival', 'Visibility at a festival']], [goals[3][0], ['Program sau producție', 'Programme or production']]],
}
const t = pick

export function Matches({ auth, lang, preferences, savePreferences, onFestivalCatalog }: {
  auth: boolean; lang: Language; preferences?: Preferences | null; savePreferences?: (value: Preferences) => Promise<void>
  onFestivalCatalog: (category: string, city: string, intent: FestivalIntent) => void
}) {
  const objective = preferences && objectives[preferences.intent]
  const [mode, setMode] = useState<Mode>('catalog')
  const [target, setTarget] = useState<Target>(objective?.target ?? 'artist')
  const [requesterRole, setRequesterRole] = useState<AccountRole | ''>(preferences?.role ?? '')
  const [intent, setIntent] = useState<Objective | ''>(preferences?.intent ?? '')
  const festivalTarget = target === 'festival'
  const role = festivalTarget ? 'artist' : target
  const allowedIntents = requesterRole ? objectivesFor(requesterRole, target) : []
  const [category, setCategory] = useState(preferences?.category ?? categories[0][0])
  const [city, setCity] = useState(preferences?.city ?? '')
  const [fallbackGoal, setFallbackGoal] = useState(baseGoals[target][0][0])
  const goal = intent ? objectives[intent].goal : requesterRole ? '' : fallbackGoal
  const [genre, setGenre] = useState('')
  const [artistType, setArtistType] = useState('')
  const [market, setMarket] = useState<Market>('RO')
  const [online, setOnline] = useState<boolean>()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<Failure>()
  const [rows, setRows] = useState<Partner[]>()
  const [hasMore, setHasMore] = useState(false)
  const [selectedId, setSelectedId] = useState<string>()
  const [compare, setCompare] = useState<string[]>([])
  const [drawer, setDrawer] = useState(false)
  const [publicSender, setPublicSender] = useState<string>()
  const source = useRef<HTMLElement>(null)
  const report = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    if (drawer) report.current?.querySelector<HTMLButtonElement>('.sd-drawer-close')?.focus()
  }, [drawer])
  const active = useRef<AbortController>(null)
  const selected = rows?.find(row => row.id === selectedId) ?? rows?.[0]
  const compareRows = rows?.filter(row => compare.includes(row.id)) ?? []
  const filters = { role, goal, category, genre }
  const fallbackResearchIntent = target === 'artist' && !requesterRole
    ? goal === goals[0][0] ? 'event_artists'
      : goal === goals[1][0] ? 'reach_new_audience'
        : goal === goals[3][0] ? 'artist_feature' : undefined
    : undefined
  const researchBrief: ArtistResearchBrief = {
    requesterRole: requesterRole || undefined, intent: intent || fallbackResearchIntent, goal, genre,
    artistType, city: mode === 'catalog' ? city : '', targetRole: target,
  }
  const comparison = role === 'artist' && compareRows.length >= 2 ? compareArtistResearch(compareRows, researchBrief, lang) : null
  useEffect(() => {
    if (!auth) return
    const controller = new AbortController()
    void request<Directory>('connect/directory', undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setPublicSender(result.member?.name)
    }).catch(() => { /* An unpublished name is left for the user to fill in. */ })
    void fetch('/api/v1/session', { cache: 'no-store', credentials: 'same-origin', signal: controller.signal }).then(async response => {
      const session = response.ok ? await response.json() : null
      if (!controller.signal.aborted) setOnline(session?.mode === 'user' && session?.liveResearchAvailable === true)
    }).catch(() => { if (!controller.signal.aborted) setOnline(false) })
    return () => { controller.abort(); active.current?.abort() }
  }, [auth])
  const clear = () => {
    active.current?.abort()
    active.current = null
    setRows(undefined); setHasMore(false); setSelectedId(undefined); setCompare([]); setDrawer(false); setPending(false); setError(undefined)
  }
  function showReport(element: HTMLElement) {
    source.current = element
    report.current?.scrollTo({ top: 0 })
    if (window.matchMedia('(min-width:731px) and (max-width:1180px)').matches) {
      setDrawer(true)
    } else if (window.matchMedia('(max-width:730px)').matches) {
      requestAnimationFrame(() => {
        if (source.current !== element || !element.isConnected) return
        report.current?.focus({ preventScroll: true })
        report.current?.scrollIntoView({ block: 'start' })
      })
    }
  }
  function close() { setDrawer(false); source.current?.focus() }
  function clearComparison() { setCompare([]); close() }
  function submitSearch(event: FormEvent) {
    event.preventDefault()
    void search()
  }
  async function search(append = false) {
    if (!auth || !goal || active.current) return
    if (festivalTarget) {
      onFestivalCatalog(category, city.trim(), asFestivalIntent(intent) ?? (goal === goals[3][0] ? 'catalog_production' : 'catalog_visibility'))
      return
    }
    if (mode === 'live' && (online !== true || !category)) return
    const existing = append && mode === 'catalog' && hasMore ? rows : undefined
    if (append && !existing) return
    if (!existing) clear()
    else setError(undefined)
    const controller = new AbortController()
    const deadline = window.setTimeout(() => controller.abort(), mode === 'live' ? 55000 : 10000)
    active.current = controller
    setPending(true)
    try {
      const sourceData = asDiscovery(await request(mode === 'live' ? 'live' : 'discover', {
        title: 'SYNQ', category: category || 'Oricare', goal, targetKind: role, genres: genre ? [genre] : [],
        artistType: role === 'artist' ? artistType : '', city: mode === 'catalog' ? city.trim() : '',
        market: mode === 'live' ? market : 'RO', webResearch: mode === 'live',
        ...(existing ? { excludeIds: existing.map(row => row.id) } : {}),
      }, controller.signal), existing)
      if (sourceData.mode !== mode) throw new Error('Unexpected search mode')
      if (active.current === controller) {
        const batch = [...sourceData.partners, ...sourceData.reserve]
        const merged = [...(existing ?? []), ...batch]
        setRows(merged)
        setHasMore(batch.length > 0 && merged.length <= 100 && sourceData.hasMore)
      }
    } catch (failure) {
      const status = failure instanceof Error ? failure.message : ''
      if (active.current === controller) setError(status === '429' ? 'quota' : status === '401' || status === '403' ? 'denied'
        : status === '422' ? 'invalid' : status === '503' && mode === 'live' ? 'unavailable' : 'missing')
    } finally {
      clearTimeout(deadline)
      if (active.current === controller) { active.current = null; setPending(false) }
    }
  }
  return <section aria-label={t(lang, ['Potriviri', 'Matches'])}>
    <div className="sd-modes" aria-label={t(lang, ['Mod de căutare', 'Search mode'])}>
      {(['catalog', 'live'] as Mode[]).map(value => <button key={value} type="button" aria-pressed={mode === value} onClick={() => { if (mode !== value) { clear(); setMode(value) } }}>
        {value === 'catalog' ? t(lang, ['Catalog local', 'Local catalog']) : t(lang, ['Căutare online', 'Online search'])}</button>)}
    </div>
    <div className="sd-grid">
      <aside className="sd-panel sd-filters">
        <h2>{t(lang, ['Filtre pentru potriviri', 'Match filters'])}</h2>
        <form className="sd-stack" onSubmit={submitSearch}>
          {!preferences && <label>{t(lang, ['Cauți ca', 'Searching as'])}<select aria-label={t(lang, ['Cauți ca', 'Searching as'])} value={requesterRole} onChange={event => {
            clear(); setRequesterRole(event.target.value as AccountRole | ''); setIntent('')
          }}>
            <option value="">{t(lang, ['Fără personalizare', 'Without personalization'])}</option>
            {targetKeys.map(value => <option value={value} key={value}>{t(lang, accountRoles[value])}</option>)}
          </select></label>}
          <label>{t(lang, ['Rolul partenerului', 'Partner role'])}<select aria-label={t(lang, ['Rolul partenerului', 'Partner role'])} value={target} onChange={event => {
            const next = event.target.value as Target
            clear(); setTarget(next); setIntent(''); setFallbackGoal(baseGoals[next][0][0]); setGenre(''); setArtistType('')
          }}>
            {targetKeys.map(value => <option value={value} key={value}>{t(lang, targetLabels[value])}</option>)}
          </select></label>
          {festivalTarget && <p className="sd-note">{t(lang, ['Festivalurile sunt în catalogul documentat, nu în căutarea de membri sau online.', 'Festivals are in the documented catalog, not in member or online search.'])}</p>}
          <label>{t(lang, ['Domeniu', 'Industry'])}<select value={category} onChange={event => { clear(); setCategory(event.target.value) }}>
            <option value="">{t(lang, mode === 'catalog' || festivalTarget ? ['Oricare', 'Any'] : ['Alege o nișă', 'Choose an industry'])}</option>
            {categories.map(pair => <option value={pair[0]} key={pair[0]}>{t(lang, pair)}</option>)}
          </select></label>
          <label>{t(lang, ['Obiectiv', 'Goal'])}{requesterRole
            ? <select aria-label={t(lang, ['Obiectiv', 'Goal'])} required value={intent} onChange={event => { clear(); setIntent(event.target.value as Objective | '') }}>
              <option value="">{t(lang, ['Alege un obiectiv', 'Choose a goal'])}</option>
              {allowedIntents.map(value => <option value={value} key={value}>{t(lang, objectives[value].label)}</option>)}
            </select>
            : <select aria-label={t(lang, ['Obiectiv', 'Goal'])} value={fallbackGoal} onChange={event => { clear(); setFallbackGoal(event.target.value) }}>
              {baseGoals[target].map(([value, label]) => <option value={value} key={value}>{t(lang, label)}</option>)}
            </select>}
          </label>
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
          <button type="submit" className="sd-action sd-primary" disabled={pending || !auth || !goal || (!festivalTarget && mode === 'live' && (online !== true || !category))}><Search size={16} aria-hidden />{t(lang, festivalTarget ? ['Caută în catalogul de festivaluri', 'Search the festival catalog'] : ['Caută potriviri', 'Find matches'])}</button>
        </form>
        {mode === 'catalog' && preferences && savePreferences && objective?.target === target && preferences.intent === intent
          && <SaveFilterDefaults language={lang} initial={preferences} category={category} city={city} save={savePreferences} />}
        {!festivalTarget && <p className="sd-note">{mode === 'catalog' ? t(lang, ['Catalogul românesc arată precedente, nu disponibilitate ori tarife confirmate.', 'The Romanian catalog shows precedents, not confirmed availability or rates.'])
          : t(lang, ['Caută identități publice prin Wikidata și idei prin Gemini. Nu trimitem datele din profil, bugetul sau mesajele.', 'Find public identities through Wikidata and ideas through Gemini. We don’t send your profile, budget or messages.'])}</p>}
      </aside>
      <section className="sd-panel sd-results" aria-label={t(lang, ['Rezultate', 'Results'])}>
        <div className="sd-title-line"><h2>{t(lang, ['Rezultate', 'Results'])}</h2><span className="sd-tag">{rows?.length ?? '–'}</span></div>
        {mode === 'live' && !festivalTarget && online === false && <p role="status">{t(lang, copy.unavailable)}</p>}
        {mode === 'live' && !festivalTarget && auth && online === undefined && <p role="status">{t(lang, ['Verificăm accesul la căutarea online…', 'Checking online search access…'])}</p>}
        {!auth && <p>{t(lang, ['Intră în cont pentru a căuta.', 'Sign in to search.'])}</p>}
        {pending && <p role="status">{t(lang, ['Se caută potriviri…', 'Finding matches…'])}</p>}
        {error && <p role="alert">{t(lang, copy[error])}</p>}
        {!rows && !pending && !error && mode === 'catalog' && auth && <p className="sd-note">{t(lang, ['Alege filtrele și caută în catalog.', 'Choose filters and search the catalog.'])}</p>}
        {rows?.length === 0 && <p role="status">{t(lang, ['Nu am găsit potriviri cu aceste filtre.', 'No matches for these filters.'])}</p>}
        {!!rows && rows.length >= 2 && <ShortlistStatus lang={lang} names={compareRows.map(row => row.name)} />}
        {rows?.map(raw => {
          const row = catalogDisplay(raw, lang)
          return <div key={row.id} className="sd-result-item sd-match-row">
            <button type="button" className="sd-row" aria-pressed={selected?.id === row.id} onClick={event => { setSelectedId(row.id); setCompare([]); showReport(event.currentTarget) }}>
              <MatchAvatar partner={row}/><span><b>{row.name}</b><small>{row.category}</small></span><ArrowRight size={16} aria-hidden />
            </button>
            <label className="sd-compare-check"><input type="checkbox" aria-label={t(lang, [`Compară ${row.name}`, `Compare ${row.name}`])} checked={compare.includes(row.id)} disabled={compare.length >= 3 && !compare.includes(row.id)} onChange={event => {
              const enabled = event.target.checked
              setCompare(previous => enabled ? [...previous, row.id].slice(0, 3) : previous.filter(id => id !== row.id))
              if (enabled && compare.length >= 1) showReport(event.currentTarget)
            }}/><span>{t(lang, ['Compară', 'Compare'])}</span></label>
            <MatchExplanation lang={lang} name={row.name} explanation={explainPartner(row, filters, lang)} mode="result" />
          </div>
        })}
        {hasMore && mode === 'catalog' && <button type="button" className="sd-action" onClick={() => void search(true)} disabled={pending}>
          {t(lang, ['Arată mai multe rezultate', 'Show more results'])}
        </button>}
      </section>
      <aside ref={report} className={'sd-panel sd-report sd-match-report' + (drawer ? ' sd-report-open' : '')} aria-label={t(lang, ['Raportul partenerului', 'Partner report'])} tabIndex={-1} onKeyDown={event => {
        if (event.key !== 'Escape') return
        if (compareRows.length >= 2) clearComparison()
        else if (drawer) close()
      }}>
        <button type="button" className="sd-action sd-drawer-close" onClick={close}><X size={17} aria-hidden />{t(lang, ['Închide detaliile', 'Close details'])}</button>
        {compareRows.length >= 2 ? <div className="sd-stack">
          <div className="sd-title-line"><h2>{t(lang, ['Comparație', 'Comparison'])}</h2><button className="sd-action" onClick={clearComparison}>{t(lang, ['Golește', 'Clear'])}</button></div>
          {comparison && <ResearchComparison comparison={comparison} lang={lang} />}
          {compareRows.map(row => <MatchReport key={row.id} raw={row} lang={lang} brief={researchBrief} filters={filters} publicSender={publicSender} compact />)}
        </div> : selected ? <>
          <MatchReport raw={selected} lang={lang} brief={researchBrief} filters={filters} publicSender={publicSender} />
          {mode === 'catalog' && category && <GroundedResearch key={selected.id} lang={lang} enabled={online === true} payload={{
            title: 'SYNQ', category, goal, targetKind: role, genres: genre ? [genre] : [], artistType: role === 'artist' ? artistType : '',
            market: 'RO', partnerName: selected.name,
          }} />}
        </> : <p className="sd-note">{t(lang, ['Alege un rezultat pentru raport și surse.', 'Select a result to see its report and sources.'])}</p>}
      </aside>
    </div>
  </section>
}
function MatchAvatar({ partner }: { partner: Partner }) {
  return partner.portrait ? <img className="sd-avatar" src={partner.portrait.url} alt="" referrerPolicy="no-referrer" loading="lazy" width={46} height={46}/>
    : <span className="sd-avatar" aria-hidden>{partner.name[0]}</span>
}
function MatchReport({ raw, lang, brief, filters, publicSender, compact }: { raw: Partner; lang: Language; brief: ArtistResearchBrief; filters: MatchFilters; publicSender?: string; compact?: boolean }) {
  const row = catalogDisplay(raw, lang)
  const research = brief.targetRole === 'artist' ? buildArtistResearch(raw, brief, lang) : null
  return <article className={compact ? 'sd-panel sd-stack' : 'sd-stack'}>
    {row.portrait && !compact && <div className="sd-cover"><img src={row.portrait.url} alt="" referrerPolicy="no-referrer" /></div>}
    {row.portrait && <a className="sd-credit" href={row.portrait.creditUrl} target="_blank" rel="noreferrer">{displayCredit(row.portrait.credit, lang)}</a>}
    <div><p className="sd-overline">{row.live ? t(lang, ['WIKIDATA · PROFIL PUBLIC', 'WIKIDATA · PUBLIC PROFILE']) : t(lang, ['CATALOG · PRECEDENT', 'CATALOG · PRECEDENT'])}</p><h2>{row.name}</h2><small>{row.category}</small></div>
    {research ? <>
      <ContextualResearch research={research} lang={lang} compact={compact} />
      {row.live && research.coverage === 'identity-only' && !compact
        && <LiveArtistIdea idea={row.activation} check={row.cons[0] ?? ""} lang={lang} />}
    </> : <>
      {row.live && lang === 'en' && <p className="sd-note">Notes provided in the original language.</p>}
      <MatchExplanation lang={lang} name={row.name} explanation={explainPartner(row, filters, lang)} mode={compact ? 'comparison' : 'report'} />
      <div className="sd-observation sd-check"><b><CircleAlert size={16} aria-hidden />{t(lang, ['Ce trebuie verificat', 'What to confirm'])}</b><p>{row.activation}</p>{row.cons.length > 0 && <ul>{row.cons.map((line,i) => <li key={i}>{line}</li>)}</ul>}</div>
      <p className="sd-note">{t(lang, ['Tariful, disponibilitatea și aderarea la SYNQ nu sunt confirmate.', 'Rates, availability, and SYNQ membership are unconfirmed.'])}</p>
      <div className="sd-stack">{row.evidence.map(item => <a className="sd-link" href={item.url} key={item.url} target="_blank" rel="noreferrer">{item.title}<ArrowUpRight size={16} aria-hidden /></a>)}</div>
    </>}
    {!compact && <>
      <CollaborationEmail key={row.id + lang} lang={lang} draft={matchDraft(raw, filters, lang, publicSender)} />
      <DiscoverActionSlot />
    </>}
  </article>
}
