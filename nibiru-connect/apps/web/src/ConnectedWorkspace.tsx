import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { BriefcaseBusiness, Compass, CreditCard, MessagesSquare, UserRound } from 'lucide-react'
import { SynqMark } from './components/SynqMark'
import { SavedSearches } from './billing/SavedSearches'
import type { Preset } from './billing/api'
import { ConnectedHub } from './connect/ConnectedHub'
import { ConnectedDossiers } from './ConnectedDossiers'
import { MemberDiscover, MemberProfile } from './discover/MemberDiscover'
import { PracticeDialog } from './discover/PracticeDialog'
import type { PracticeIdentity } from './discover/practicePartners'
import { ListingInvitation } from './discover/ListingInvitation'
import { PreferenceEditor } from './personalization/PreferenceEditor'
import { PreferenceSummary } from './personalization/PreferenceFields'
import { LanguageSwitch } from './personalization/language'
import { useLanguage } from './personalization/useLanguage'
import { usePreferences } from './personalization/usePreferences'
import type { Preferences } from './personalization/model'
import type { Profile } from './Portal'
import './styles/editorial.css'
import './styles/connectedWorkspace.css'

const BillingPage = lazy(async () => ({ default: (await import('./billing/BillingPage')).BillingPage }))

type View = 'discover' | 'connect' | 'campaigns' | 'profile' | 'billing'
type Route = View | 'profile/listing'
const groups = [
  { title: { ro: 'Parteneriate', en: 'Partnerships' }, views: ['discover', 'connect', 'campaigns'] },
  { title: { ro: 'Contul tău', en: 'Your account' }, views: ['profile', 'billing'] },
] as const
const views: readonly View[] = groups.flatMap(group => [...group.views])
const hints = {
  ro: { discover: 'Potriviri și rapoarte', connect: 'Mesaje și oferte', campaigns: 'Dosare și rezultate', profile: 'Listare și preferințe', billing: 'Plan și facturare' },
  en: { discover: 'Matches and reports', connect: 'Chats and offers', campaigns: 'Deals and results', profile: 'Listing and preferences', billing: 'Plan and billing' },
}
const labels = {
  ro: { discover: 'Descoperă', connect: 'Connect', campaigns: 'Campanii', profile: 'Profil', billing: 'Abonament' },
  en: { discover: 'Discover', connect: 'Connect', campaigns: 'Campaigns', profile: 'Profile', billing: 'Subscription' },
}
const icons = { discover: Compass, connect: MessagesSquare, campaigns: BriefcaseBusiness, profile: UserRound, billing: CreditCard }
const viewFromURL = (): Route => {
  const part = location.hash.slice(1)
  if (part === 'profile/listing') return part
  return views.find(key => key === part) ?? 'discover'
}

export function ConnectedWorkspace({ profile }: { profile: Profile }) {
  const [language, setLanguage] = useLanguage()
  const [route, setRoute] = useState<Route>(viewFromURL)
  const view = route === 'profile/listing' ? 'profile' : route
  const heading = useRef<HTMLHeadingElement>(null)
  const previous = useRef(route)
  const [activeThreadId, setActiveThreadId] = useState<string>()
  const [practice, setPractice] = useState<PracticeIdentity>()
  const [editing, setEditing] = useState(false)
  const [notice, setNotice] = useState(false)
  const [briefOutlet, setBriefOutlet] = useState<HTMLSpanElement | null>(null)
  const [filterVersion, setFilterVersion] = useState(0)
  const [activePreset, setActivePreset] = useState<Preset>()
  const { data, failed, save, retry } = usePreferences()
  const preferences = activePreset?.preferences ?? data?.preferences ?? null
  const t = (romanian: string, english: string) => language === 'ro' ? romanian : english

  useEffect(() => {
    const update = () => { setRoute(viewFromURL()); setEditing(false); setNotice(false) }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])

  useEffect(() => {
    document.title = labels[language][view] + ' · SYNQ'
  }, [language, view])

  useEffect(() => {
    if (previous.current === route) return
    previous.current = route
    // The listing editor manages its own deep-link focus and scroll.
    if (route !== 'profile/listing') {
      heading.current?.focus({ preventScroll: true })
      window.scrollTo({ top: 0 })
    }
  }, [route])

  function navigate(next: Route) {
    if (next !== route) { setEditing(false); setNotice(false) }
    setRoute(next)
    if (location.hash !== '#' + next) location.hash = next
  }

  async function saveAsDefault(value: Preferences | null) {
    await save(value)
    setActivePreset(undefined)
  }

  async function savePreferences(value: Preferences | null) {
    await saveAsDefault(value)
    setEditing(false)
    setNotice(true)
    setFilterVersion(version => version + 1)
  }

  const showBrief = view === 'discover' && !!preferences && !editing
  const preferencePanel = (view === 'discover' || view === 'profile') && <section className="sd sd-panel synq-pref-panel" data-discovery-brief={showBrief || undefined} aria-labelledby="synq-pref-heading">
    <h2 id="synq-pref-heading">{view === 'profile' ? t('Preferințe Discover', 'Discover preferences') : t('Obiectivul tău', 'Your goal')}</h2>
    {!data && !failed && <p role="status">{t('Se încarcă preferințele…', 'Loading preferences…')}</p>}
    {failed && <>
      <p role="alert">{t('Preferințele nu sunt disponibile momentan.', 'Your preferences are temporarily unavailable.')}</p>
      <button type="button" className="sd-action" onClick={retry}>{t('Reîncearcă', 'Try again')}</button>
    </>}
    {data && (editing ? <PreferenceEditor language={language} initial={preferences} save={savePreferences} cancel={() => setEditing(false)} /> : <>
      {preferences && <PreferenceSummary language={language} preferences={preferences} />}
      <div className="synq-pref-actions">
        {showBrief && <span className="synq-brief-slot" ref={setBriefOutlet} />}
        <button type="button" className="sd-action" onClick={() => { setNotice(false); setEditing(true) }}>
          {preferences ? t('Editează preferințele', 'Edit preferences') : t('Alege un obiectiv', 'Choose a goal')}
        </button>
        {activePreset && <button type="button" className="sd-action" onClick={() => {
          setActivePreset(undefined)
          setFilterVersion(version => version + 1)
        }}>{t('Revino la filtrele implicite', 'Restore default filters')}</button>}
      </div>
    </>)}
    {notice && <p role="status">{t('Preferințe actualizate.', 'Preferences updated.')}</p>}
  </section>

  return <div className="synq-workspace">
    <aside className="synq-rail">
      <a className="synq-wordmark" href="#discover" aria-label="SYNQ">
        <SynqMark decorative />
      </a>
      <nav aria-label={t('Navigare principală','Main navigation')}>
        {groups.map(group => <div key={group.title.en} className="synq-nav-group">
          <p className="synq-nav-title">{group.title[language]}</p>
          {group.views.map(key => {
            const Icon = icons[key]
            return <a key={key} href={'#'+key} aria-current={view === key ? 'page' : undefined}
              aria-label={labels[language][key]} aria-describedby={'nav-hint-'+key}>
              <Icon size={19} aria-hidden strokeWidth={view === key ? 2.4 : 1.8} />
              <span>{labels[language][key]}<small id={'nav-hint-'+key}>{hints[language][key]}</small></span>
            </a>
          })}
        </div>)}
      </nav>
      <div className="synq-rail-account"><span>{profile.name}</span><a href="/api/v1/logout">{t('Deconectare','Sign out')}</a></div>
    </aside>
    <div className="synq-content">
      <header className="synq-masthead">
        <div><p className="synq-masthead-context"><span>SYNQ</span> / {t('Spațiu de lucru', 'Workspace')}</p><h1 ref={heading} tabIndex={-1}>{labels[language][view]}</h1></div>
        <LanguageSwitch language={language} change={setLanguage} />
      </header>
      <main className="synq-workspace-main" aria-label={labels[language][view]}>
        {view === 'discover' && preferencePanel}
        {view === 'billing' && <Suspense fallback={<p role="status">{t('Se încarcă abonamentele…', 'Loading subscriptions…')}</p>}>
          <BillingPage language={language} />
        </Suspense>}
        {view === 'discover' && data && <SavedSearches language={language} preferences={preferences}
          goToBilling={() => navigate('billing')} apply={preset => {
            setActivePreset(preset)
            setFilterVersion(version => version + 1)
          }} />}
        {view === 'discover' && (data || failed) && <MemberDiscover key={filterVersion + ':' + (preferences?.intent ?? '')}
          auth lang={language} briefOutlet={briefOutlet} preferences={preferences} savePreferences={saveAsDefault} onPractice={setPractice} onConversation={threadId => {
            setActiveThreadId(threadId)
            navigate('connect')
          }} />}
        {view === 'connect' && <ConnectedHub language={language} activeThreadId={activeThreadId} preferences={preferences} viewerId={data?.viewer} onPractice={setPractice} goToDossiers={() => navigate('campaigns')} />}
        {view === 'profile' && (data || failed) && <MemberProfile auth lang={language} initialName={profile.name} initialRole={data?.preferences?.role} focusListing={route === 'profile/listing'} preferencesPanel={preferencePanel} />}
        {view === 'campaigns' && <ConnectedDossiers language={language} onOpenThread={threadId => {
          setActiveThreadId(threadId)
          navigate('connect')
        }} />}
      </main>
    </div>
    {practice && <PracticeDialog demo={practice} viewerId={data?.viewer} lang={language} close={() => setPractice(undefined)} />}
    {profile.listingInvitationPending && <ListingInvitation lang={language} home={view === 'discover'} customize={() => navigate('profile/listing')} />}
  </div>
}
