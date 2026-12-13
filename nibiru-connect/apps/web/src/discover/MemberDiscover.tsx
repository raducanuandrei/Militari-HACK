import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowRight, ClipboardList, Pencil, ArrowUpRight, CircleAlert, Layers, MessageCircle, Search, SlidersHorizontal, UserRound, X } from 'lucide-react'
import { categories, feeLabel, goals, normalize, parseFee, pick, precedents, request, roles } from './model'
import type { Directory, Language, ListingDraft, Member, MemberRole, Pair, Precedent, ProfileData } from './model'
import { ProfileDashboard } from './ProfileDashboard'
import { Matches } from './Matches'
import { ContextualResearch, DiscoverActionSlot, ResearchComparison, ShortlistStatus } from './ContextualResearch'
import { buildArtistResearch, compareArtistResearch, type ArtistResearchBrief } from './artistResearch'
import type { Partner } from './matchData'
import { festivals } from './festivals'
import { asFestivalIntent, festivalContext, type FestivalIntent } from './festivalIntent'
import { SaveFilterDefaults } from '../personalization/PreferenceEditor'
import { accountRoles, cityLimit, messageStarter, objectives, type AccountRole, type Preferences } from '../personalization/model'
import './discover.css'

type Shared = { auth: boolean; lang: Language }
type DiscoverProps = Shared & { onConversation: (threadId: string) => void; onProfile?: () => void; preferences?: Preferences | null; savePreferences?: (value: Preferences) => Promise<void> }
const t = pick
const names = Object.keys(roles) as MemberRole[]
const clean = (name: string) => name.trim().replace(/\s+/gu, ' ')
const displayCode = (id: string) => '#' + id.slice(-8)

export function MemberDiscover(props: DiscoverProps) {
  return <Discover key={String(props.auth)} {...props} />
}
function Discover({ auth, lang, onConversation, onProfile, preferences, savePreferences }: DiscoverProps) {
  const wantsFestivals = preferences && objectives[preferences.intent].target === 'festival'
  const [mode, setMode] = useState<'catalog' | 'members' | 'matches'>(() => wantsFestivals || !auth ? 'catalog' : preferences ? 'matches' : 'members')
  const [role, setRole] = useState<AccountRole | ''>(wantsFestivals ? 'festival' : '')
  const [city, setCity] = useState(wantsFestivals ? preferences.city : '')
  const [industry, setIndustry] = useState(wantsFestivals ? preferences.category : '')
  const [catalogSubmitted, setCatalogSubmitted] = useState(false)
  const [festivalOverride, setFestivalOverride] = useState<FestivalIntent>()
  const savedFestivalIntent = asFestivalIntent(preferences?.intent)
  const activeFestivalIntent = festivalOverride ?? savedFestivalIntent
  const festivalBrief = activeFestivalIntent ? festivalContext(activeFestivalIntent) : undefined
  const [query, setQuery] = useState('')
  const [records, setRecords] = useState<Member[]>()
  const [selectedMember, setSelectedMember] = useState<Member>()
  const [selection, setSelection] = useState('')
  const [compare, setCompare] = useState<string[]>([])
  const [drawer, setDrawer] = useState(false)
  const drawerSource = useRef<HTMLElement>(null)
  const [viewer, setViewer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const report = useRef<HTMLElement>(null)
  const results = useRef<HTMLElement>(null)
  const focusFestivalResults = useRef(false)
  useLayoutEffect(() => {
    if (drawer) report.current?.querySelector<HTMLButtonElement>('.sd-drawer-close')?.focus()
  }, [drawer])
  useLayoutEffect(() => {
    if (focusFestivalResults.current) {
      focusFestivalResults.current = false
      results.current?.focus({ preventScroll: true })
      results.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [mode])
  const requestId = useRef(0)
  const searchingFestivals = mode === 'catalog' && role === 'festival'
  const selectedCity = normalize(city)
  const festivalMatches = searchingFestivals && catalogSubmitted
    ? festivals.filter(entry => (!industry || entry.industries.includes(industry))
      && normalize(entry.name + ' ' + entry.category.join(' ')).includes(normalize(query)))
      .sort((a, b) => Number(b.cityKeys.includes(selectedCity)) - Number(a.cityKeys.includes(selectedCity)))
    : []
  const filtered = searchingFestivals ? festivalMatches : precedents.filter(entry => (!role || entry.role === role)
    && normalize(entry.name + ' ' + entry.category.join(' ')).includes(normalize(query)))
  const selectedCatalog = filtered.find(entry => entry.id === selection) ?? filtered[0]
  const comparisons = filtered.filter(entry => compare.includes(entry.id))
  const reset = () => { setCatalogSubmitted(false); requestId.current++; setDrawer(false); setRecords(undefined); setSelectedMember(undefined); setError(''); setBusy(false); setCompare([]); setSelection('') }
  function openFestivalCatalog(nextIndustry: string, nextCity: string, intent?: FestivalIntent) {
    reset()
    focusFestivalResults.current = true
    setFestivalOverride(intent)
    setMode('catalog'); setRole('festival'); setQuery(''); setIndustry(nextIndustry); setCity(nextCity)
    setCatalogSubmitted(true)
  }
  function goToReport(source: HTMLElement) {
    drawerSource.current = source
    if (window.matchMedia('(min-width:731px) and (max-width:1180px)').matches) {
      setDrawer(true)
    } else if (window.matchMedia('(max-width:730px)').matches) {
      requestAnimationFrame(() => {
        if (drawerSource.current !== source || !source.isConnected) return
        report.current?.focus({ preventScroll: true })
        report.current?.scrollIntoView({ block: 'start' })
      })
    }
  }
  function closeDrawer() {
    setDrawer(false)
    drawerSource.current?.focus()
  }
  function clearComparison() { setCompare([]); closeDrawer() }
  async function search(event: FormEvent) {
    event.preventDefault()
    if (searchingFestivals && auth) { setCatalogSubmitted(true); return }
    if (mode === 'members' && role === 'festival' && auth) {
      openFestivalCatalog(industry, city)
      setQuery(query.trim())
      return
    }
    if (mode !== 'members' || !auth || busy || clean(query).length < 2) return
    const id = ++requestId.current
    setBusy(true); setError(''); setRecords(undefined); setSelectedMember(undefined)
    try {
      const session = await request<Directory>('connect/directory')
      const result = await request<{ viewer: string; members: Member[] }>('connect/members/search', { viewer: session.viewer, query: clean(query), role: role === 'festival' ? null : role || null })
      if (result.viewer !== session.viewer || !Array.isArray(result.members)) throw new Error('Session changed')
      if (requestId.current !== id) return
      setViewer(session.viewer); setRecords(result.members)
    } catch { if (requestId.current === id) setError(t(lang, ['Căutarea nu a fost confirmată. Verifică sesiunea și încearcă din nou.', 'We couldn’t complete the search. Check your session and try again.'])) }
    finally { if (requestId.current === id) setBusy(false) }
  }
  return <section className="sd sd-discover" aria-label={t(lang, ['Descoperă parteneri', 'Discover partners'])}>
    <header className="sd-heading"><div>
      <span className="sd-overline">{t(lang, ['REȚEAUA SYNQ', 'SYNQ NETWORK'])}</span>
      <h1>{t(lang, ['Descoperă parteneri', 'Discover partners'])}</h1>
      <p>{t(lang, ['Găsește un membru sau documentează o colaborare înainte să deschizi discuția.', 'Find a member or explore documented precedents before you start a conversation.'])}</p>
    </div>{onProfile && auth && <button className="sd-action" onClick={onProfile}><UserRound size={17} />{t(lang, ['Profilul meu', 'My profile'])}</button>}</header>
    <div className="sd-modes" aria-label={t(lang, ['Sursa rezultatelor', 'Results source'])}>
      {(['members', 'matches', 'catalog'] as const).map(value => <button key={value} aria-pressed={mode === value} onClick={() => { if (value !== mode) { reset(); setFestivalOverride(undefined); setMode(value); setQuery(''); setRole(value === 'catalog' && wantsFestivals ? 'festival' : '') } }}>
        {value === 'members' ? t(lang, ['Membri SYNQ', 'SYNQ members']) : value === 'matches' ? t(lang, ['Potriviri', 'Matches']) : t(lang, ['Catalog documentat', 'Documented catalog'])}</button>)}
    </div>
    {mode === 'matches' ? <Matches auth={auth} lang={lang} preferences={preferences} savePreferences={savePreferences} onFestivalCatalog={openFestivalCatalog} /> : <div className="sd-grid">
      <aside className="sd-panel sd-filters">
        <h2><SlidersHorizontal size={17} aria-hidden />{t(lang, ['Filtre', 'Filters'])}</h2>
        <form className="sd-stack" onSubmit={search}>
          <label>{role === 'festival' ? t(lang, ['Numele festivalului', 'Festival name']) : t(lang, ['Nume sau alias', 'Name or alias'])}
            <input type="search" value={query} disabled={mode === 'members' && !auth} maxLength={70} onChange={event => { reset(); setQuery(event.target.value) }}
              placeholder={role === 'festival' ? 'Electric Castle' : t(lang, ['Ex. numele artistului', 'E.g. an artist’s name'])} /></label>
          <label>{t(lang, ['Rolul partenerului', 'Partner role'])}
            <select aria-label={t(lang, ['Rolul partenerului', 'Partner role'])} value={role} onChange={event => { reset(); setFestivalOverride(undefined); setRole(event.target.value as AccountRole | '') }}>
              <option value="">{t(lang, ['Toate rolurile', 'All roles'])}</option>
              {names.map(value => <option key={value} value={value}>{t(lang, roles[value])}</option>)}
              {auth && <option value="festival">{t(lang, ['Festival (catalog)', 'Festival (catalog)'])}</option>}</select></label>
          {mode === 'members' && role === 'festival' && <p className="sd-note">{t(lang, ['Festivalurile sunt în catalogul documentat, nu în lista de membri.', 'Festivals are in the documented catalog, not in the member directory.'])}</p>}
          {searchingFestivals && <>
            <label>{t(lang, ['Nișă', 'Industry'])}<select value={industry} onChange={event => { reset(); setIndustry(event.target.value) }}>
              <option value="">{t(lang, ['Oricare', 'Any'])}</option>
              {categories.map(pair => <option key={pair[0]} value={pair[0]}>{t(lang, pair)}</option>)}
            </select></label>
            <label>{t(lang, ['Oraș preferat', 'Preferred city'])}<input maxLength={cityLimit} value={city}
              onChange={event => { reset(); setCity(event.target.value) }} /></label>
            <button type="submit" className="sd-action sd-primary" disabled={!auth}>
              <Search size={16} aria-hidden />{t(lang, ['Caută festivaluri', 'Find festivals'])}
            </button>
          </>}
          {mode === 'members' && <button className="sd-action sd-primary" type="submit" disabled={!auth || busy || (role !== 'festival' && clean(query).length < 2)}><Search size={16} aria-hidden />{busy ? t(lang, ['Se caută…', 'Searching…']) : t(lang, role === 'festival' ? ['Caută în catalogul de festivaluri', 'Search the festival catalog'] : ['Caută după nume', 'Search by name'])}</button>}
        </form>
        {searchingFestivals && savedFestivalIntent && activeFestivalIntent === savedFestivalIntent && preferences && savePreferences
          && <SaveFilterDefaults language={lang} initial={preferences} category={industry} city={city} save={savePreferences} />}
        <p className="sd-note">{mode === 'members'
          ? t(lang, ['Sunt găsiți doar membrii care au ales să apară. Numele de afișare nu certifică identitatea.', 'Only opt-in members appear. Display names do not verify identity.'])
          : t(lang, ['Acestea sunt exemple documentate, nu rezultate live, oferte ori confirmări de disponibilitate.', 'These are documented precedents, not live results, offers, or confirmations of availability.'])}</p>
      </aside>
      <section ref={results} tabIndex={-1} className="sd-panel sd-results" aria-label={t(lang, ['Rezultate', 'Results'])}>
        <div className="sd-title-line"><h2>{t(lang, ['Rezultate', 'Results'])}</h2>
          <span className="sd-tag">{mode === 'catalog' ? searchingFestivals && !catalogSubmitted ? '–' : filtered.length : records?.length ?? '–'}</span></div>
        {mode === 'members' ? <>
          {!auth && <Empty icon={<UserRound />} title={t(lang, ['Intră în cont pentru a găsi membri', 'Sign in to find members'])} />}
          {auth && role !== 'festival' && !records && !busy && !error && <Empty icon={<Search />} title={t(lang, ['Caută un partener după nume', 'Search for a partner by name'])} body={t(lang, ['Scrie cel puțin două litere pentru a vedea listările autentificate.', 'Enter at least two letters to see listings from signed-in members.'])} />}
          {busy && <p role="status">{t(lang, ['Se caută membri…', 'Searching for members…'])}</p>}
          {error && <p role="alert">{error}</p>}
          {records?.length === 0 && <p role="status">{t(lang, ['Nu am găsit alt membru vizibil cu acest nume.', 'No other listed member matches that name.'])}</p>}
          {records?.map(member => <button className="sd-row" key={member.partnerId} aria-pressed={selectedMember?.partnerId === member.partnerId}
            onClick={event => { setSelectedMember(member); goToReport(event.currentTarget) }}>
            <Avatar name={member.name} /><span><b>{member.name}</b><small>{t(lang, roles[member.role])} · {displayCode(member.partnerId)}</small></span><ArrowRight size={16} aria-hidden /></button>)}
        </> : <>
          {searchingFestivals && festivalBrief && <div className="sd-observation" data-festival-brief="">
            <h3>{t(lang, festivalBrief.label)}</h3>
            <p>{t(lang, festivalBrief.check)}</p>
          </div>}
          {searchingFestivals && !catalogSubmitted
            ? <Empty icon={<Search />} title={t(lang, ['Caută în catalogul de festivaluri', 'Search the festival catalog'])} />
            : filtered.length === 0 && <Empty icon={<Search />} title={t(lang, ['Niciun precedent găsit', 'No matching precedent'])}
              body={searchingFestivals ? t(lang, ['Încearcă alt nume sau altă nișă.', 'Try another name or industry.'])
                : t(lang, ['Schimbă numele sau rolul.', 'Try another name or role.'])} />}
          {filtered.length >= 2 && <ShortlistStatus lang={lang} names={comparisons.map(entry => entry.name)} />}
          {filtered.map(entry => <div className="sd-result-item" key={entry.id}>
            <button type="button" className="sd-row" aria-pressed={selectedCatalog?.id === entry.id} onClick={event => { setSelection(entry.id); goToReport(event.currentTarget) }}>
              <Avatar name={entry.name} image={entry.image} /><span><b>{entry.name}</b><small>{[t(lang, entry.category), entry.city].filter(Boolean).join(" · ")}</small></span><ArrowRight size={16} aria-hidden /></button>
            <label className="sd-compare-check"><input type="checkbox" aria-label={t(lang, [`Compară ${entry.name}`, `Compare ${entry.name}`])} checked={compare.includes(entry.id)} disabled={compare.length >= 3 && !compare.includes(entry.id)} onChange={event => { const checked = event.target.checked; setCompare(previous => checked ? [...previous, entry.id].slice(0, 3) : previous.filter(id => id !== entry.id)); if (checked && compare.length >= 1) goToReport(event.currentTarget) }} /><span>{t(lang, ['Compară', 'Compare'])}</span></label>
          </div>)}
        </>}
      </section>
      <aside ref={report} className={'sd-panel sd-report' + (drawer ? ' sd-report-open' : '')} aria-label={t(lang, ['Raportul partenerului', 'Partner report'])} tabIndex={-1}
        onKeyDown={event => {
          if (event.key !== 'Escape') return
          if (comparisons.length >= 2) clearComparison()
          else if (drawer) closeDrawer()
        }}>
        <button type="button" className="sd-action sd-drawer-close" onClick={closeDrawer}><X size={17} aria-hidden />{t(lang, ['Închide detaliile', 'Close details'])}</button>
        {mode === 'members' ? selectedMember
          ? <MemberReport key={selectedMember.partnerId + selectedMember.revision} member={selectedMember} viewer={viewer} lang={lang} onConversation={onConversation} preferences={preferences} />
          : <Empty icon={<MessageCircle />} title={t(lang, ['Detaliile apar aici', 'Partner details appear here'])} body={t(lang, ['Alege un membru din rezultate pentru a vedea serviciul, tariful și mesajele.', 'Select a member to see their service, rate and messaging options.'])} />
          : comparisons.length >= 2 ? <Compare entries={comparisons} lang={lang} clear={clearComparison} preferences={preferences} />
          : selectedCatalog ? <CatalogReport entry={selectedCatalog} lang={lang} preferences={preferences} /> : <Empty icon={<Layers />} title={t(lang, ['Niciun raport selectat', 'No report selected'])} />}
      </aside>
    </div>}
  </section>
}

function Avatar({ name, image }: { name: string; image?: string }) {
  return image ? <img className="sd-avatar" src={import.meta.env.BASE_URL + 'partner-portraits/' + image} alt="" width={50} height={50} />
    : <span className="sd-avatar" aria-hidden>{name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toLocaleUpperCase()}</span>
}
function Empty({ icon, title, body }: { icon: ReactNode; title: string; body?: string }) {
  return <div className="sd-empty"><i aria-hidden>{icon}</i><strong>{title}</strong>{body && <p>{body}</p>}</div>
}
function catalogArtist(entry: Precedent, lang: Language): Partner {
  return {
    id: entry.id, catalogKey: 'artist-' + entry.id, name: entry.name, category: t(lang, entry.category),
    rationale: t(lang, entry.why), activation: t(lang, entry.check),
    evidence: [{ title: t(lang, ['Sursa din catalog', 'Catalog source']), url: entry.source, detail: t(lang, entry.why) }],
    fit: null, risk: null, costEur: null, pros: [], cons: [], contactUrl: '', website: '',
  }
}
function catalogBrief(preferences?: Preferences | null): ArtistResearchBrief {
  const objective = preferences && objectives[preferences.intent]
  return {
    targetRole: 'artist', requesterRole: preferences?.role, city: preferences?.city,
    ...(objective && objective.target === 'artist' ? { intent: preferences?.intent, goal: objective.goal } : {}),
  }
}
function CatalogReport({ entry, lang, preferences }: { entry: Precedent; lang: Language; preferences?: Preferences | null }) {
  const research = entry.role === 'artist' ? buildArtistResearch(catalogArtist(entry, lang), catalogBrief(preferences), lang) : null
  return <article className="sd-stack">
    {entry.image && <div className="sd-cover"><img src={import.meta.env.BASE_URL + 'partner-portraits/' + entry.image} alt="" /></div>}
    {entry.creditUrl && <a className="sd-credit" href={entry.creditUrl} target="_blank" rel="noreferrer">{entry.credit} · {t(lang, ['arhivă', 'archive'])}</a>}
    <div><p className="sd-overline">{t(lang, ['CATALOG · PRECEDENT', 'CATALOG · PRECEDENT'])}</p><h2>{entry.name}</h2><small>{[t(lang, entry.category), entry.city].filter(Boolean).join(" · ")}</small></div>
    {research ? <ContextualResearch research={research} lang={lang} /> : <>
      <div className="sd-observation"><b>{t(lang, ['De ce merită o discuție', 'Why start a conversation'])}</b><p>{t(lang, entry.why)}</p></div>
      <div className="sd-observation sd-check"><b><CircleAlert size={16} aria-hidden />{t(lang, ['Ce trebuie verificat', 'What to confirm'])}</b><p>{t(lang, entry.check)}</p></div>
      <a className="sd-link" href={entry.source} target="_blank" rel="noreferrer">{t(lang, ['Vezi sursa', 'View source'])}<ArrowUpRight size={16} aria-hidden /></a>
    </>}
    <DiscoverActionSlot />
  </article>
}
function Compare({ entries, lang, clear, preferences }: { entries: Precedent[]; lang: Language; clear: () => void; preferences?: Preferences | null }) {
  const brief = catalogBrief(preferences)
  const comparison = entries.every(entry => entry.role === 'artist') ? compareArtistResearch(entries.map(entry => catalogArtist(entry, lang)), brief, lang) : null
  return <div className="sd-stack"><div className="sd-title-line"><h2>{t(lang, ['Comparație', 'Comparison'])}</h2><button className="sd-action" onClick={clear}>{t(lang, ['Golește', 'Clear'])}</button></div>
    {comparison && <ResearchComparison comparison={comparison} lang={lang} />}
    {entries.map(entry => {
      const research = entry.role === 'artist' ? buildArtistResearch(catalogArtist(entry, lang), brief, lang) : null
      return <article key={entry.id} className="sd-observation sd-stack">
        <div className="sd-person"><Avatar name={entry.name} image={entry.image} /><h3>{entry.name}</h3></div>
        {research ? <ContextualResearch research={research} lang={lang} compact /> : <>
          <p><b>{t(lang, ['Documentat: ', 'Documented: '])}</b>{t(lang, entry.why)}</p>
          <p><b>{t(lang, ['De verificat: ', 'To confirm: '])}</b>{t(lang, entry.check)}</p>
          <a className="sd-link" href={entry.source} target="_blank" rel="noreferrer">{t(lang, ['Sursa', 'Source'])}<ArrowUpRight size={15} aria-hidden /></a>
        </>}
        {entry.creditUrl && <a className="sd-credit" href={entry.creditUrl} target="_blank" rel="noreferrer">{entry.credit}</a>}
      </article>
    })}
  </div>
}
function MemberReport({ member, lang, viewer, onConversation, preferences }: Omit<DiscoverProps, 'auth' | 'onProfile'> & { member: Member; viewer: string }) {
  const [message, setMessage] = useState('')
  const starter = messageStarter(lang, preferences ?? null, member.role)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef(false)
  const attempt = useRef<{ text: string; key: string }>(null)
  async function send(event: FormEvent) {
    event.preventDefault()
    const text = message.trim()
    if (!text || text.length > 2000 || pending.current) return
    pending.current = true; setBusy(true); setError('')
    if (attempt.current?.text !== text) attempt.current = { text, key: crypto.randomUUID() }
    try {
      const result = await request<{ threadId: string }>('connect/messages', { viewer, partnerId: member.partnerId, revision: member.revision, requestId: attempt.current.key, message: text })
      if (!/^[\w-]{20,64}$/.test(result.threadId)) throw new Error('Invalid thread')
      onConversation(result.threadId)
    } catch { setError(t(lang, ['Trimiterea nu a fost confirmată. Verifică lista din Connect; dacă profilul s-a schimbat, caută din nou.', 'Delivery was not confirmed. Check Connect; if the listing changed, search again.'])) }
    finally { pending.current = false; setBusy(false) }
  }
  return <article className="sd-stack"><div className="sd-person"><Avatar name={member.name} /><div><p className="sd-overline">{t(lang, ['MEMBRU SYNQ', 'SYNQ MEMBER'])}</p><h2>{member.name}</h2><small>{t(lang, roles[member.role])} · {displayCode(member.partnerId)}</small></div></div>
    <div className="sd-observation"><b>{feeLabel(lang, member.feeCents)}</b>{member.service && <p>{member.service}</p>}</div>
    <p className="sd-note">{t(lang, ['Date publicate de membru. Confirmă codul și termenii înainte de a trimite informații private.', 'Member-published information. Confirm the code and terms before sharing private information.'])}</p>
    <form className="sd-stack" onSubmit={send}><label>{t(lang, ['Mesaj pentru partener', 'Message for partner'])}<textarea rows={4} maxLength={2000} value={message} onChange={e => setMessage(e.target.value)} disabled={busy} /></label>
      {starter && <button className="sd-action" type="button" disabled={busy || Boolean(message.trim())} onClick={() => setMessage(starter)}>
        {t(lang, ['Folosește un mesaj de pornire', 'Use a message starter'])}
      </button>}
      <button className="sd-action sd-primary" type="submit" disabled={busy || !message.trim()}><MessageCircle size={16} aria-hidden />{busy ? t(lang, ['Se trimite…', 'Sending…']) : t(lang, ['Trimite în Connect', 'Send in Connect'])}</button>
      {error && <p role="alert">{error}</p>}
    </form>
  </article>
}

type ProfileProps = Shared & { initialRole?: string; initialName?: string; focusListing?: boolean; onDone?: () => void; preferencesPanel?: ReactNode }
type DraftRecord = {
  viewer: string; revision: string | null
  draft: { name: string; role: MemberRole | null; service: string; feeCents: number | null } | null
}
const mappedRole = (role?: string): AccountRole | '' => Object.keys(accountRoles).includes(role?.toLowerCase() ?? '') ? role?.toLowerCase() as AccountRole : ''
export function MemberProfile(props: ProfileProps) {
  return <ProfileWorkspace key={String(props.auth)} {...props} />
}
function ProfileWorkspace({ auth, lang, initialRole, initialName, onDone, focusListing, preferencesPanel }: ProfileProps) {
  const [account, setAccount] = useState<ProfileData>()
  const [directory, setDirectory] = useState<Directory>()
  const [draft, setDraft] = useState<DraftRecord>()
  const [reload, setReload] = useState(0)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!auth) return
    const controller = new AbortController()
    Promise.all([
      request<ProfileData>('account-profile', undefined, controller.signal),
      request<Directory>('connect/directory', undefined, controller.signal),
      request<DraftRecord>('account-profile/listing-draft', undefined, controller.signal),
    ]).then(([a, d, copy]) => {
      if (controller.signal.aborted) return
      if (a.viewer !== d.viewer || a.viewer !== copy.viewer) { setFailed(true); return }
      setAccount(a); setDirectory(d); setDraft(copy)
    }).catch(() => { if (!controller.signal.aborted) setFailed(true) })
    return () => controller.abort()
  }, [auth, reload])
  const retry = () => { setFailed(false); setAccount(undefined); setDirectory(undefined); setDraft(undefined); setReload(n => n + 1) }
  const configuredRole = account?.profile?.role || mappedRole(initialRole)
  const ready = auth && !failed && account && directory && draft
  return <section className="sd profile-page" aria-label={t(lang, ['Profilul meu', 'My profile'])}>
    {(!ready || onDone) && <header className="sd-heading"><div><p className="sd-overline">{t(lang, ['CONT SYNQ', 'SYNQ ACCOUNT'])}</p><h1>{t(lang, ['Profilul meu', 'My profile'])}</h1><p>{t(lang, ['Alege separat ce păstrezi privat și ce pot vedea ceilalți membri.', 'Choose separately what stays private and what other members can see.'])}</p></div>
      {onDone && <button className="sd-action" onClick={onDone}>{t(lang, ['Mergi la Descoperă', 'Go to Discover'])}<ArrowRight size={17} aria-hidden /></button>}</header>}
    {!auth ? <p className="sd-panel">{t(lang, ['Intră în cont ca să salvezi profilul.', 'Sign in to save your profile.'])}</p>
      : failed ? <div className="sd-panel sd-stack"><p role="alert">{t(lang, ['Profilul nu a putut fi încărcat.', 'We couldn’t load your profile.'])}</p><button className="sd-action" onClick={retry}>{t(lang, ['Reîncearcă', 'Try again'])}</button></div>
      : !account || !directory || !draft ? <p className="sd-panel" role="status">{t(lang, ['Se încarcă profilul…', 'Loading profile…'])}</p>
      : <ProfileDashboard key={account.viewer} viewer={account.viewer} lang={lang}
          name={account.profile?.name || initialName || t(lang, ['Profilul meu', 'My profile'])}
          role={configuredRole ? t(lang,accountRoles[configuredRole]) : t(lang,['Rol neconfigurat','Role not set'])}
          listed={!!directory.member} draft={!!draft.draft} focusListing={focusListing}
          preferences={preferencesPanel}
          identity={<PrivateEditor key={account.viewer + account.revision} account={account} lang={lang} initialRole={initialRole} initialName={initialName} saved={setAccount} />}
          listing={<ListingEditor key={directory.viewer} directory={directory} lang={lang} focusListing={focusListing}
            initialRole={initialRole} account={account} copy={draft} setCopy={setDraft}
            saved={member => setDirectory({ ...directory, member })} />} />}
  </section>
}

function RoleSelect({ value, onChange, lang, disabled }: { value: MemberRole | ''; onChange: (value: MemberRole | '') => void; lang: Language; disabled?: boolean }) {
  return <select required disabled={disabled} value={value} onChange={event => onChange(event.target.value as MemberRole | '')}>
    <option value="">{t(lang, ['Alege rolul', 'Choose a role'])}</option>{names.map(role => <option key={role} value={role}>{t(lang, roles[role])}</option>)}</select>
}
function PromptSelect({ options, val, set, lang }: { options: Pair[]; val: string; set: (value: string) => void; lang: Language }) {
  return <select required value={val} onChange={event => set(event.target.value)}><option value="">{t(lang, ['Alege o opțiune', 'Choose an option'])}</option>
    {options.map(pair => <option value={pair[0]} key={pair[0]}>{t(lang, pair)}</option>)}</select>
}
function PrivateEditor({ account, lang, initialRole, initialName, saved }: Omit<ProfileProps, 'auth' | 'onDone'> & { account: ProfileData; saved: (profile: ProfileData) => void }) {
  const [name, setName] = useState(account.profile?.name ?? initialName ?? '')
  const [role, setRole] = useState<AccountRole | ''>(account.profile?.role ?? mappedRole(initialRole))
  const [category, setCategory] = useState(account.profile?.category ?? '')
  const [goal, setGoal] = useState(account.profile?.goal ?? '')
  const [editing, edit] = useState(!account.profile)
  const detailFields = {
    audience: [['Public țintă', 'Target audience'], 140],
    tags: [['Stil și cuvinte-cheie', 'Style and keywords'], 140],
    social: [['Conturi sociale', 'Social accounts'], 180],
    colors: [['Culori de identitate', 'Brand colors'], 100],
  } as const
  const [details, setDetails] = useState(account.profile?.details ?? {})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!role || !clean(name) || !category || !goal || busy) return
    setBusy(true); setError(false)
    try {
      const result = await request<ProfileData>('account-profile', { viewer: account.viewer, revision: account.revision, profile: { name: clean(name), role, category, goal, details } })
      if (result.viewer !== account.viewer || !result.profile) throw new Error('Session changed')
      saved(result)
    } catch { setError(true) } finally { setBusy(false) }
  }
  if (!editing && account.profile) return <>
    <h2><UserRound size={19} aria-hidden />{t(lang, ['Identitate și stil', 'Identity and style'])}</h2>
    <dl className="profile-identity">
      <div><dt>{t(lang,['Domeniu','Industry'])}</dt><dd>{t(lang,categories.find(x=>x[0]===account.profile?.category) ?? [category,category])}</dd></div>
      {(Object.keys(detailFields) as (keyof typeof detailFields)[]).map(key=><div key={key}>
        <dt>{detailFields[key][0][lang==='ro'?0:1]}</dt>
        <dd>{key==='tags' && details[key] ? <span className="profile-tags">{details[key].split(',').map(v=>v.trim()).filter(Boolean).map((tag,i)=><span key={i}>{tag}</span>)}</span> : details[key] || '—'}</dd>
      </div>)}
    </dl>
    <p className="sd-note" role="status">{t(lang, ['Există un profil privat salvat.', 'A private profile is saved.'])}</p>
    <button type="button" className="sd-action sd-primary profile-edit" onClick={()=>edit(true)}><Pencil size={16} aria-hidden />{t(lang,['Editează profilul','Edit profile'])}</button>
  </>
  return <form className="profile-private sd-stack" aria-label={t(lang, ['Profil privat', 'Private profile'])} onSubmit={save}><h2><UserRound size={19} aria-hidden />{t(lang, ['Identitate și stil', 'Identity and style'])}</h2>
    <p>{t(lang, ['Aceste date rămân pe contul tău. Salvarea nu te face vizibil în căutare.', 'These details stay with your account. Saving does not make you searchable.'])}</p>
    <label>{t(lang, ['Nume privat', 'Private name'])}<input required maxLength={70} value={name} onChange={event => setName(event.target.value)} autoComplete="off" /></label>
    <label>{t(lang, ['Rol privat', 'Private role'])}<select required value={role} onChange={event => setRole(event.target.value as AccountRole | '')}>
      <option value="">{t(lang, ['Alege rolul', 'Choose a role'])}</option>
      {(Object.keys(accountRoles) as AccountRole[]).map(value => <option key={value} value={value}>{t(lang, accountRoles[value])}</option>)}
    </select></label>
    <label>{t(lang, ['Domeniu', 'Industry'])}<PromptSelect options={categories} lang={lang} val={category} set={setCategory} /></label>
    <label>{t(lang, ['Obiectiv', 'Goal'])}<PromptSelect options={goals} lang={lang} val={goal} set={setGoal} /></label>
    {(Object.keys(detailFields) as (keyof typeof detailFields)[]).map(key=><label key={key}>{detailFields[key][0][lang==='ro'?0:1]}
      <input maxLength={detailFields[key][1]} autoComplete="off" value={details[key] ?? ''}
        onChange={event=>setDetails({...details,[key]:event.target.value})} />
    </label>)}
    <div className="profile-edit-actions">
      <button className="sd-action sd-primary" type="submit" disabled={busy || !clean(name) || !role || !goal || !category}>{t(lang, ['Salvează profilul privat', 'Save private profile'])}</button>
      {account.profile && <button className="sd-action" type="button" disabled={busy} onClick={()=>{
        const stored=account.profile!;setName(stored.name);setRole(stored.role);setCategory(stored.category);setGoal(stored.goal);setDetails(stored.details ?? {});setError(false);edit(false)
      }}>{t(lang,['Renunță','Cancel'])}</button>}
    </div>
    {account.revision && !error && <small role="status">{t(lang, ['Există un profil privat salvat.', 'A private profile is saved.'])}</small>}
    {error && <small role="alert">{t(lang, ['Nu s-a salvat. Verifică datele și reîncarcă pagina.', 'Not saved. Check your details and reload.'])}</small>}
  </form>
}
function ListingEditor({ directory, lang, saved, copy, setCopy, account, initialRole, focusListing }: {
  directory: Directory; lang: Language; saved: (member: Member | null) => void; account: ProfileData
  copy: DraftRecord; setCopy: (value: DraftRecord) => void; initialRole?: string; focusListing?: boolean
}) {
  const listed = directory.member
  const source = copy.draft ?? listed
  const [name, setName] = useState(source?.name ?? '')
  const preferredRole = mappedRole(account.profile?.role ?? initialRole)
  const publicRole = preferredRole === 'festival' ? '' : preferredRole
  const [role, setRole] = useState<MemberRole | ''>(source ? source.role ?? '' : publicRole)
  const [service, setService] = useState(source?.service ?? '')
  const [rate, setRate] = useState(source?.feeCents == null ? '' : (source.feeCents / 100).toFixed(2))
  const [consent, setConsent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState<Pair | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const feeCents = parseFee(rate)
  const canDraft = !busy && feeCents !== undefined && !!(clean(name) || role || service.trim() || rate.trim())
  const canPublish = consent && !!role && clean(name).length >= 2 && feeCents !== undefined && !busy
  useLayoutEffect(() => {
    if (!focusListing) return
    form.current?.focus({ preventScroll: true })
    form.current?.scrollIntoView({ block: 'start' })
  }, [focusListing])
  function edited() {
    setConsent(false); setNotice(null); setError('')
  }

  async function saveDraft(event: FormEvent) {
    event.preventDefault()
    if (!canDraft) return
    edited(); setBusy(true)
    try {
      const result = await request<DraftRecord>('account-profile/listing-draft', {
        viewer: directory.viewer, revision: copy.revision,
        draft: { name: clean(name), role: role || null, service: service.trim(), feeCents },
      })
      if (result.viewer !== directory.viewer || !result.draft || !result.revision) throw new Error('Session changed')
      setCopy(result)
      setNotice(['Ciornă salvată. Doar tu o poți vedea.', 'Draft saved. Only you can see it.'])
    } catch {
      setError(t(lang, ['Ciorna nu s-a salvat. Verifică datele și reîncarcă pagina.', 'Draft not saved. Check your details and reload.']))
    } finally { setBusy(false) }
  }
  async function publish(member: ListingDraft | null) {
    if (busy || (member && !canPublish)) return
    setBusy(true); setError(''); setNotice(null)
    try {
      const result = await request<Directory>('connect/members', {
        viewer: directory.viewer, revision: listed?.revision ?? null, draftRevision: copy.revision, member,
      })
      if (result.viewer !== directory.viewer || !!result.member !== !!member) throw new Error('Session changed')
      saved(result.member)
      if (result.member) setCopy({ viewer: directory.viewer, revision: null, draft: null })
      setConsent(false)
      setNotice(result.member
        ? ['Listarea este vizibilă membrilor SYNQ.', 'SYNQ members can see your listing.']
        : ['Listarea a fost retrasă.', 'Your listing has been removed.'])
    } catch (failure) { setError(failure instanceof Error && failure.message === '422'
      ? t(lang, ['Verifică numele, serviciul și tariful. Numele rezervate și adresele de e-mail nu se acceptă.', 'Check the name, service and rate. Reserved names and email addresses are not allowed.'])
      : t(lang, ['Schimbarea nu a fost confirmată. Reîncarcă și încearcă din nou.', 'The change was not confirmed. Reload and try again.'])) }
    finally { setBusy(false) }
  }
  return <form className="sd-panel sd-stack sd-listing" aria-labelledby="listing-title" ref={form} tabIndex={-1}
    noValidate onSubmit={saveDraft}>
    <h2 id="listing-title"><ClipboardList size={19} aria-hidden />{t(lang, ['Listarea mea în SYNQ', 'My SYNQ listing'])}</h2>
    {listed && <small>{t(lang, ['Vizibil acum: ', 'Currently listed: '])}{listed.name} · {displayCode(listed.partnerId)}</small>}
    <p>{listed
      ? t(lang, ['Salvarea unei ciorne nu schimbă listarea deja publicată.', 'Saving a draft does not change your published listing.'])
      : t(lang, ['Ciorna este privată. Doar membrii autentificați pot vedea ce alegi să publici.', 'Your draft is private. Only signed-in members can see what you choose to publish.'])}</p>
    {account.profile && account.profile.role !== 'festival' && <button className="sd-copy-profile" type="button" disabled={busy} onClick={() => {
      if (!account.profile || account.profile.role === 'festival') return
      edited(); setName(account.profile.name); setRole(account.profile.role)
    }}>{t(lang, ['Folosește numele și rolul din profil', 'Use my profile name and role'])}</button>}
    <label>{t(lang, ['Nume de afișare', 'Display name'])}<input disabled={busy} required minLength={2} maxLength={70} value={name}
      onChange={event => { edited(); setName(event.target.value) }} autoComplete="off" /></label>
    <label>{t(lang, ['Rol afișat', 'Listed role'])}<RoleSelect lang={lang} value={role} disabled={busy} onChange={value => { edited(); setRole(value) }} /></label>
    <label>{t(lang, ['Serviciu oferit (opțional)', 'Service offered (optional)'])}<input disabled={busy} maxLength={600} value={service}
      onChange={event => { edited(); setService(event.target.value) }} autoComplete="off" /></label>
    <label>{t(lang, ['Tarif orientativ (EUR, opțional)', 'Indicative rate (EUR, optional)'])}<input disabled={busy} maxLength={12}
      inputMode="decimal" value={rate} aria-invalid={feeCents === undefined} onChange={event => { edited(); setRate(event.target.value) }} autoComplete="off" /></label>
    {feeCents === undefined && <small role="alert">{t(lang, ['Introdu un tarif valid cu cel mult două zecimale.', 'Enter a valid rate with up to two decimal places.'])}</small>}
    <section className="sd-observation sd-preview" aria-labelledby="listing-preview">
      <h3 className="sd-overline" id="listing-preview">{t(lang, ['CE VOR VEDEA MEMBRII', 'WHAT MEMBERS WILL SEE'])}</h3>
      <strong>{clean(name) || t(lang, ['Numele tău de afișare', 'Your display name'])}</strong>
      <p className="sd-preview-role">{role ? t(lang, roles[role]) : t(lang, ['Alege rolul', 'Choose a role'])}
        {feeCents !== undefined && <> · {feeLabel(lang, feeCents)}</>}</p>
      {service.trim() && <p>{service.trim()}</p>}
    </section>
    <label className="sd-consent"><input type="checkbox" disabled={busy} checked={consent} onChange={event => setConsent(event.target.checked)} />
      {t(lang, ['Afișează aceste date membrilor SYNQ și permite-le să-mi scrie.', 'Show these details to SYNQ members and allow them to message me.'])}</label>
    <div className="sd-actions">
      <button className="sd-action" type="submit" disabled={!canDraft}>{t(lang, ['Salvează ciorna', 'Save draft'])}</button>
      <button className="sd-action sd-primary" type="button" disabled={!canPublish}
        onClick={() => { if (role) void publish({ name: clean(name), role, service: service.trim(), feeCents }) }}>
        {listed ? t(lang, ['Actualizează listarea', 'Update listing']) : t(lang, ['Publică listarea', 'Publish listing'])}</button>
      {listed && <button className="sd-action" type="button" disabled={busy} onClick={() => void publish(null)}>
        <ArrowDown size={16} aria-hidden />{t(lang, ['Retrage listarea', 'Unlist profile'])}</button>}
    </div>
    {notice && <small role="status">{t(lang, notice)}</small>}
    {error && <small role="alert">{error}</small>}
  </form>
}
