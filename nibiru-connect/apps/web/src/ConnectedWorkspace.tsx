import { useEffect, useState } from 'react'
import { BriefcaseBusiness, Compass, MessagesSquare, UserRound } from 'lucide-react'
import { SynqMark } from './components/SynqMark'
import { ConnectedHub } from './connect/ConnectedHub'
import { ConnectedDossiers } from './ConnectedDossiers'
import { MemberDiscover, MemberProfile } from './discover/MemberDiscover'
import { ListingInvitation } from './discover/ListingInvitation'
import type { Profile } from './Portal'
import './styles/editorial.css'
import './styles/connectedWorkspace.css'

type Lang = 'ro' | 'en'
type View = 'discover' | 'connect' | 'campaigns' | 'profile'
type Route = View | 'profile/listing'
const views = ['discover', 'connect', 'campaigns', 'profile'] as const
const labels = {
  ro: { discover: 'Descoperă', connect: 'Connect', campaigns: 'Campanii', profile: 'Profil' },
  en: { discover: 'Discover', connect: 'Connect', campaigns: 'Campaigns', profile: 'Profile' },
}
const icons = { discover: Compass, connect: MessagesSquare, campaigns: BriefcaseBusiness, profile: UserRound }
const viewFromURL = (): Route => {
  const part = location.hash.slice(1)
  if (part === 'profile/listing') return part
  return views.find(key => key === part) ?? 'discover'
}
function storedLang(): Lang {
  try { return localStorage.getItem('synq:language') === 'en' ? 'en' : 'ro' }
  catch { return 'ro' }
}

export function ConnectedWorkspace({ profile }: { profile: Profile }) {
  const [language, setLanguage] = useState<Lang>(storedLang)
  const [route, setRoute] = useState<Route>(viewFromURL)
  const view = route === 'profile/listing' ? 'profile' : route
  const [activeThreadId, setActiveThreadId] = useState<string>()
  const t = (romanian: string, english: string) => language === 'ro' ? romanian : english
  useEffect(() => {
    const update = () => setRoute(viewFromURL())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    document.documentElement.lang = language
    try { localStorage.setItem('synq:language', language) } catch { /* preference is optional */ }
  }, [language])

  function navigate(next: Route) {
    setRoute(next)
    if (location.hash !== '#' + next) location.hash = next
  }

  return <div className="synq-workspace">
    <aside className="synq-rail">
      <a className="synq-wordmark" href="#discover" onClick={() => navigate('discover')} aria-label="SYNQ">
        <SynqMark /><span>synq</span>
      </a>
      <nav aria-label={t('Navigare principală','Main navigation')}>
        {views.map(key => {
          const Icon = icons[key]
          return <a key={key} href={'#'+key} aria-current={view === key ? 'page' : undefined}
            onClick={() => navigate(key)}><Icon size={18} aria-hidden />{labels[language][key]}</a>
        })}
      </nav>
      <div className="synq-rail-account"><span>{profile.name}</span><a href="/api/v1/logout">{t('Deconectare','Sign out')}</a></div>
    </aside>
    <div className="synq-content">
      <header className="synq-masthead">
        <div><p className="synq-masthead-context"><span>SYNQ</span> / {t('Spațiu de lucru', 'Workspace')}</p><h1>{labels[language][view]}</h1></div>
        <div className="synq-lang" role="group" aria-label={t('Limba aplicației','App language')}>
          {(['ro','en'] as const).map(key => <button key={key} type="button" lang={key}
            aria-pressed={language === key} onClick={() => setLanguage(key)}>{key.toUpperCase()}</button>)}
        </div>
      </header>
      <main className="synq-workspace-main" aria-label={labels[language][view]}>
        {view === 'discover' && <MemberDiscover auth lang={language} onConversation={threadId => {
          setActiveThreadId(threadId)
          navigate('connect')
        }} />}
        {view === 'connect' && <ConnectedHub language={language} activeThreadId={activeThreadId} goToDossiers={() => navigate('campaigns')} />}
        {view === 'profile' && <MemberProfile auth lang={language} initialRole={profile.role} focusListing={route === 'profile/listing'} />}
        {view === 'campaigns' && <ConnectedDossiers language={language} onOpenThread={threadId => {
          setActiveThreadId(threadId)
          navigate('connect')
        }} />}
      </main>
    </div>
    {profile.listingInvitationPending && <ListingInvitation lang={language} home={view === 'discover'} customize={() => navigate('profile/listing')} />}
  </div>
}
