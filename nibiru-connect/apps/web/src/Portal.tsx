import { requestSignal } from './requestSignal'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { ArrowRight, BarChart3, Building2, HelpCircle, Music2, Radio, ShieldCheck, Sparkles, Tent } from 'lucide-react'
import { SynqMark } from './components/SynqMark'
import { profiles, roles, type Role } from './data/demo/profiles'
import { pick, type Language, type Pair } from './discover/model'
import { Modal } from './hub/Common'
import { events, ranking } from './hub/model'
import { LanguageSwitch } from './personalization/language'
import { useLanguage } from './personalization/useLanguage'
import { accountRoles, objectives, readPending, storePending, type AccountRole, type Objective, type Preferences, type Target } from './personalization/model'
import { LandingSummary, ObjectiveChoices, OptionalFilters, PartnerChoices, PreferenceSummary, RoleChoices } from './personalization/PreferenceFields'
import { inviteRoute, resumeInvite, saveInviteForSignIn } from './discover/privateInvitation'
import { portable } from './runtime'
import { accountRoute, createGuest, guestName, guestNameLimit, markSignedTab, type Guest } from './guestSession'
import './styles/editorial.css'
import './portal.css'

export type Profile = { role: Role; name: string; auth: boolean; guest?: Guest; demoLanguage?: Language; listingInvitationPending?: boolean }
type Session = { mode: 'demo' | 'guest' | 'login' | 'user' | 'loading' | 'error'; name: string; listingInvitationPending?: boolean }
const demoIcons = [Building2, Music2, Tent]
const hero: Record<AccountRole, { title: Pair; description: Pair }> = {
  brand: {
    title: ['Cu cine crești?', 'Who will you grow with?'],
    description: ['Găsește un brand cu un public nou, un creator, un artist sau un festival. Compară opțiunile și negociază oferta în SYNQ.', 'Find a brand with a new audience, a creator, an artist or a festival. Compare partners and negotiate your offer in SYNQ.'],
  },
  artist: {
    title: ['Scena ta, oferta ta.', 'Your stage, your offer.'],
    description: ['Explorează festivaluri și pregătește colaborări cu branduri.', 'Explore festivals and plan collaborations with brands.'],
  },
  creator: {
    title: ['Ideile tale, partenerii tăi.', 'Your ideas, your partners.'],
    description: ['Găsește branduri și creatori potriviți pentru următorul proiect.', 'Find brands and creators for your next project.'],
  },
  festival: {
    title: ['Festivalul tău, sponsorii tăi.', 'Your festival, your sponsors.'],
    description: ['Pregătește lineupul și găsește parteneri pentru ediția următoare.', 'Build your lineup and find partners for your next edition.'],
  },
}
const nav = {
  about: ['Despre', 'About'],
  festivals: ['Festivaluri', 'Festivals'],
  partners: ['Parteneri', 'Partners'],
  help: ['Ajutor', 'Help'],
} satisfies Record<string, Pair>
type NavItem = keyof typeof nav

export function Portal({ initialRole, enter }: { initialRole?: Role; enter: (p: Profile) => void }) {
  const [language, setLanguage] = useLanguage()
  const t = (ro: string, en: string) => pick(language, [ro, en])
  const [demoRole, setDemoRole] = useState<Role>(() => {
    try {
      const previous = !portable ? sessionStorage.getItem('deal-role') : null
      return initialRole ?? roles.find(role => role === previous) ?? 'Brand'
    } catch { return initialRole ?? 'Brand' }
  })
  const [account] = useState(() => portable ? null : accountRoute())
  const authFailed = new URLSearchParams(location.search).get('auth') === 'failed'
  const [invite] = useState(() => inviteRoute(location.hash) ?? (authFailed ? resumeInvite() : null))
  const [inviteSignInError, setInviteSignInError] = useState(false)
  const [restore] = useState(() => authFailed ? readPending() : null)
  const [role, setRole] = useState<AccountRole | ''>(restore?.role ?? '')
  const [auth, setAuth] = useState<Session>({ mode: portable ? 'demo' : account ? 'loading' : 'guest', name: '' })
  const [about, setAbout] = useState<NavItem>()
  const [demoLanguage, setDemoLanguage] = useState<Language>(() => {
    try { return localStorage.getItem('synq:demo-match-language') === 'en' ? 'en' : 'ro' }
    catch { return 'ro' }
  })
  const enterAccount = useEffectEvent((session: Session) => {
    enter({ role: 'Brand', name: session.name || 'SYNQ', auth: true, listingInvitationPending: session.listingInvitationPending })
  })
  const demo = auth.mode === 'demo'
  const activeHero = hero[demo ? demoRole.toLowerCase() as AccountRole : role || 'brand']

  useEffect(() => {
    if (!account) return
    const controller = new AbortController()
    void fetch('/api/v1/session', { credentials: 'same-origin', cache: 'no-store', signal: requestSignal(15000, controller.signal) })
      .then(async response => {
        if (!response.ok) throw new Error('Session unavailable')
        const result = await response.json() as Session
        if (!['demo', 'login', 'user'].includes(result.mode)) throw new Error('Invalid session')
        if (controller.signal.aborted) return
        markSignedTab(result.mode === 'user')
        setAuth(result.mode === 'login' && account === 'check' ? { mode: 'guest', name: '' } : result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setAuth({ mode: account === 'required' ? 'error' : 'guest', name: '' })
      })
    return () => controller.abort()
  }, [account])
  useEffect(() => {
    if (auth.mode === 'user') enterAccount(auth)
  }, [auth])

  const navItems: NavItem[] = demo ? ['about', 'festivals', 'partners', 'help'] : ['about', 'help']
  const info: Record<NavItem, string> = {
    about: t('SYNQ ajută brandurile, artiștii, creatorii și festivalurile să găsească parteneri și să pregătească colaborări.',
      'SYNQ helps brands, artists, creators and festivals find partners and plan collaborations.'),
    festivals: demo ? events.join(' · ') : '',
    partners: demo ? ranking('emv', '', 0, '').map(record => record.name).join(' · ') : '',
    help: demo
      ? t('Alege un profil demonstrativ și explorează exemplul fără parolă.', 'Choose a demo profile and explore the example without a password.')
      : auth.mode === 'guest'
        ? t('Alege un rol și un obiectiv sau sari direct la nume. Poți explora fără cont. Simulările rămân în acest tab.',
          'Choose a role and a goal or skip to your name. Explore without an account. Simulations stay in this tab.')
        : t('Crearea contului, autentificarea și resetarea parolei se fac prin Auth0.', 'Auth0 handles sign-up, sign-in and password resets.'),
  }

  return <div className="landing synq-editorial-login" data-mode={auth.mode} data-role={demo ? demoRole : role}>
    <div className="festival-bg" aria-hidden />
    {about && <Modal title={pick(language, nav[about])} close={() => setAbout(undefined)} closeLabel={t('Închide', 'Close')}>
      <p>{info[about]}</p>
    </Modal>}
    <header className="topbar__inner">
      <span className="logo synq-login-mark"><SynqMark /></span>
      <div className="login-nav">{navItems.map(key => <button key={key} type="button" onClick={() => setAbout(key)}>
        {key === 'help' && <HelpCircle size={16} aria-hidden />}{pick(language, nav[key])}
      </button>)}</div>
      <div className="synq-login-tools">
        {!demo && <LanguageSwitch language={language} change={setLanguage} />}
        {demo && <span className="demo-pill synq-login-state">{t('Date demo fictive', 'Fictional demo data')}</span>}
      </div>
    </header>
    <main className="entry">
      <div className="pitch">
        <p className="kicker"><span aria-hidden />{t('PARTENERIATE DE BRAND', 'BRAND PARTNERSHIPS')}</p>
        <h1>{pick(language, activeHero.title)}</h1>
        <p className="pitch-desc">{demo && language === 'ro' ? profiles[demoRole].description : pick(language, activeHero.description)}</p>
        <div className="selling">
          <span><Sparkles aria-hidden />{t('Potriviri după brief', 'Brief-based matching')}</span>
          <span><Radio aria-hidden />{t('Drepturi și exclusivitate', 'Rights and exclusivity')}</span>
          <span><BarChart3 aria-hidden />{t('Valoare media și ROI', 'Media value and ROI')}</span>
        </div>
      </div>
      <section className="access stack" aria-labelledby="synq-entry-title">
        {auth.mode === 'login' && invite ? <>
          <h2 id="synq-entry-title">{t('Ai primit o invitație', 'You received an invitation')}</h2>
          <p>{t('Intră în SYNQ cu adresa la care ai primit invitația.', 'Sign in to SYNQ using the email that received the invitation.')}</p>
          {inviteSignInError && <p role="alert">{t('Permite stocarea în acest tab, apoi încearcă din nou.', 'Enable storage in this tab, then try again.')}</p>}
          {(['login', 'signup'] as const).map(mode => <button key={mode} type="button" className="btn btn--primary" onClick={() => {
            if (invite.token && !saveInviteForSignIn(invite.token)) { setInviteSignInError(true); return }
            location.assign('/api/v1/login?' + new URLSearchParams({ mode, lang: language }))
          }}>{mode === 'login' ? t('Intră în cont', 'Sign in') : t('Creează cont', 'Create account')}</button>)}
        </> : auth.mode === 'login' || auth.mode === 'guest' ? <Onboarding language={language} role={role} setRole={setRole}
          restore={restore} authFailed={authFailed} enterGuest={auth.mode === 'guest' ? enter : undefined} /> : demo ? <>
          <h2 id="synq-entry-title">{t('Alege un profil', 'Choose a profile')}</h2>
          <div className="synq-demo-language">
            <span>{pick(demoLanguage, ['Limba potrivirilor demo', 'Demo match language'])}</span>
            <div className="synq-lang" role="group" aria-label={pick(demoLanguage, ['Limba potrivirilor demo', 'Demo match language'])}>
              {(['ro', 'en'] as const).map(item => <button key={item} type="button" lang={item} aria-pressed={demoLanguage === item}
                onClick={() => {
                  setDemoLanguage(item)
                  try { localStorage.setItem('synq:demo-match-language', item) } catch { /* Optional preference. */ }
                }}>{item.toUpperCase()}</button>)}
            </div>
          </div>
          <div className="roles">{roles.map((value, i) => {
            const Icon = demoIcons[i]
            return <button key={value} type="button" aria-pressed={value === demoRole}
              onClick={() => {
                setDemoRole(value)
                try { if (!portable) sessionStorage.setItem('deal-role', value) } catch { /* Optional preference. */ }
              }}><Icon size={20} aria-hidden />{pick(language, accountRoles[value.toLowerCase() as AccountRole])}</button>
          })}</div>
          <div className="identity"><b>{profiles[demoRole].name.slice(0, 2).toUpperCase()}</b>
            <span>{profiles[demoRole].name}<small>{t('Profil demonstrativ', 'Demo profile')}</small></span>
          </div>
          <button type="button" className="btn btn--primary" onClick={() => enter({ name: profiles[demoRole].name, role: demoRole, auth: false, demoLanguage })}>
            {t('Intră în SYNQ', 'Enter SYNQ')}<ArrowRight size={20} aria-hidden />
          </button>
        </> : <>
          <h2 id="synq-entry-title">{t('Acces în cont', 'Account access')}</h2>
          {auth.mode === 'error' ? <>
            <p role="alert">{t('Serviciul de acces nu răspunde.', 'We couldn’t reach the sign-in service.')}</p>
            <button type="button" className="btn btn--primary" onClick={() => location.reload()}>{t('Reîncearcă', 'Try again')}</button>
          </> : <p role="status">{t('Verificăm sesiunea…', 'Checking your session…')}</p>}
        </>}
      </section>
    </main>
  </div>
}

function Onboarding({ language, role, setRole, restore, authFailed, enterGuest }: {
  language: Language; role: AccountRole | ''; setRole: (role: AccountRole) => void
  restore: Preferences | null; authFailed: boolean; enterGuest?: (profile: Profile) => void
}) {
  const [displayName, setDisplayName] = useState('')
  const [step, setStep] = useState<'role' | 'objective' | 'preview' | 'access'>(restore ? 'preview' : 'role')
  const [target, setTarget] = useState<Target | ''>(restore ? objectives[restore.intent].target : '')
  const [intent, setIntent] = useState<Objective | ''>(restore?.intent ?? '')
  const [category, setCategory] = useState(restore?.category ?? '')
  const [city, setCity] = useState(restore?.city ?? '')
  const [refinementsOpen, setRefinementsOpen] = useState(Boolean(restore?.category || restore?.city))
  const heading = useRef<HTMLHeadingElement>(null)
  const focusHeading = useRef(false)
  const t = (ro: string, en: string) => pick(language, [ro, en])
  const preferences = role && intent ? { role, intent, category, city: city.trim() } : null

  useEffect(() => {
    if (focusHeading.current) heading.current?.focus()
  }, [step])

  function go(next: typeof step) {
    focusHeading.current = true
    setStep(next)
  }
  function authenticate(mode: 'signup' | 'login') {
    storePending(step === 'preview' ? preferences : null)
    location.assign('/api/v1/login?' + new URLSearchParams({ mode, lang: language }))
  }

  const titles = {
    role: t('Cine ești?', 'Who are you?'),
    objective: t('Cu cine vrei să lucrezi?', 'Who do you want to work with?'),
    preview: t('Rezumatul căutării', 'Your search brief'),
    access: enterGuest ? t('Cum te numești?', 'What’s your name?') : t('Acces în cont', 'Account access'),
  }
  return <>
    {step !== 'access' && <p className="kicker"><span aria-hidden />
      {step === 'role' ? t('Pasul 1 din 2', 'Step 1 of 2') : step === 'objective' ? t('Pasul 2 din 2', 'Step 2 of 2') : t('Rezumat', 'Review')}
      {role && step !== 'role' && ' · ' + pick(language, accountRoles[role])}
    </p>}
    <h2 id="synq-entry-title" tabIndex={-1} ref={heading}>{titles[step]}</h2>
    {authFailed && <p role="alert">{t('Autentificarea nu s-a încheiat. Poți încerca din nou.', 'Sign-in didn’t finish. You can try again.')}</p>}
    {step === 'role' && <>
      {enterGuest && <p className="synq-guest-note">{t('Încearcă SYNQ fără cont. Ai nevoie doar de un nume.', 'Try SYNQ without an account. All you need is a name.')}</p>}
      <RoleChoices language={language} value={role} advance change={next => {
        if (next !== role) { setRole(next); setTarget(''); setIntent(''); setCategory(''); setCity(''); setRefinementsOpen(false) }
        go('objective')
      }} />
    </>}
    {step === 'objective' && role && <>
      <PartnerChoices language={language} value={target} change={next => {
        if (next !== target) { setTarget(next); setIntent('') }
      }} />
      <ObjectiveChoices language={language} role={role} target={target} value={intent} change={setIntent} />
      {target && <details className="synq-refinements" open={refinementsOpen}
        onToggle={event => setRefinementsOpen(event.currentTarget.open)}>
        <summary>{t('Nișă și oraș (opțional)', 'Industry and city (optional)')}</summary>
        <OptionalFilters language={language} category={category} city={city} changeCategory={setCategory} changeCity={setCity} />
      </details>}
      <button type="button" className="btn btn--primary" disabled={!intent} onClick={() => go('preview')}>
        {t('Vezi rezumatul', 'Review your brief')}<ArrowRight size={20} aria-hidden />
      </button>
    </>}
    {step === 'preview' && preferences && (enterGuest
      ? <div className="synq-landing-summary"><PreferenceSummary language={language} preferences={preferences} /></div>
      : <LandingSummary language={language} preferences={preferences} />)}
    {(step === 'preview' || step === 'access') && (enterGuest ? <form className="synq-optional synq-guest" onSubmit={event => {
      event.preventDefault()
      if (guestName(displayName)) enterGuest(createGuest(displayName, role || 'brand', step === 'preview' ? preferences : null))
    }}>
      <label>{t('Nume afișat', 'Display name')}
        <input required autoComplete="nickname" maxLength={guestNameLimit} value={displayName}
          placeholder={t('Numele tău sau al echipei', 'Your name or team name')}
          onChange={event => setDisplayName(event.target.value)} />
      </label>
      <p className="synq-guest-note">{t('Conversațiile demo rămân în acest tab. Nu se trimit mesaje reale.',
        'Demo chats stay in this tab. No real messages are sent.')}</p>
      <button type="submit" className="btn btn--primary" disabled={!guestName(displayName)}>
        {t('Intră în SYNQ', 'Enter SYNQ')}<ArrowRight size={20} aria-hidden />
      </button>
    </form> : <>
      {step === 'access' && <p className="note"><ShieldCheck size={17} aria-hidden />
        {t('Vei intra în Discover. Poți alege un obiectiv oricând.', 'You’ll open Discover. You can choose a goal at any time.')}</p>}
      <button type="button" className="btn btn--primary" onClick={() => authenticate('signup')}>
        {t('Creează cont', 'Create account')}<ArrowRight size={20} aria-hidden />
      </button>
    </>)}
    <div className="synq-auth-actions">
      {step === 'objective' && <button type="button" onClick={() => go('role')}>{t('Înapoi', 'Back')}</button>}
      {step === 'preview' && <button type="button" onClick={() => go('objective')}>{t('Editează', 'Edit')}</button>}
      {step === 'access' ? <button type="button" onClick={() => go('role')}>{t('Personalizează', 'Personalize')}</button>
        : (!enterGuest || step !== 'preview') && <button type="button" onClick={() => go('access')}>{t('Sari peste', 'Skip')}</button>}
      {!enterGuest && <button type="button" onClick={() => authenticate('login')}>{t('Am deja cont', 'I already have an account')}</button>}
    </div>
  </>
}
