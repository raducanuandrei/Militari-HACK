import { useEffect, useState } from 'react'
import { BriefcaseBusiness, Compass, MessagesSquare, UserRound } from 'lucide-react'
import { SynqMark } from './components/SynqMark'
import { ConnectedHub } from './connect/ConnectedHub'
import { ConnectedDossiers } from './ConnectedDossiers'
import { MemberDiscover, MemberProfile } from './discover/MemberDiscover'
import type { Profile } from './Portal'
import './styles/editorial.css'
import './styles/connectedWorkspace.css'

type Lang = 'ro' | 'en'
type View = 'discover' | 'connect' | 'campaigns' | 'profile'
const views = ['discover', 'connect', 'campaigns', 'profile'] as const
const labels = {
  ro: { discover: 'Descoperă', connect: 'Connect', campaigns: 'Campanii', profile: 'Profil' },
  en: { discover: 'Discover', connect: 'Connect', campaigns: 'Campaigns', profile: 'Profile' },
}
const icons = { discover: Compass, connect: MessagesSquare, campaigns: BriefcaseBusiness, profile: UserRound }
const viewFromURL = () => {
  const part = location.hash.slice(1)
  return views.find(key => key === part) ?? 'discover'
}
function storedLang(): Lang {
  try { return localStorage.getItem('synq:language') === 'en' ? 'en' : 'ro' }
  catch { return 'ro' }
}

export function ConnectedWorkspace({ profile }: { profile: Profile }) {
  const [language, setLanguage] = useState<Lang>(storedLang)
  const [view, setView] = useState<View>(viewFromURL)
  const [activeThreadId, setActiveThreadId] = useState<string>()
  const t = (romanian: string, english: string) => language === 'ro' ? romanian : english
  useEffect(() => {
    const update = () => setView(viewFromURL())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    if (location.hash) return
    const controller = new AbortController()
    void fetch('/api/v1/partners/account-profile', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(async response => response.ok ? response.json() : null)
      .then((result: { profile?: unknown } | null) => {
        if (!controller.signal.aborted && result?.profile === null && !location.hash) location.hash = 'profile'
      }).catch(() => undefined)
    return () => controller.abort()
  }, [])
  useEffect(() => {
    document.documentElement.lang = language
    try { localStorage.setItem('synq:language', language) } catch { /* preference is optional */ }
  }, [language])

  function navigate(next: View) {
    setView(next)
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
        {view === 'profile' && <MemberProfile auth lang={language} initialRole={profile.role} />}
        {view === 'campaigns' && <ConnectedDossiers language={language} onOpenThread={threadId => {
          setActiveThreadId(threadId)
          navigate('connect')
        }} />}
      </main>
    </div>
  </div>
}
