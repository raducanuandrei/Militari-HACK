import { ArtistBookingEditor, InternalContact, InternalInbox } from './InternalConnect'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, ChevronRight, Pencil } from 'lucide-react'
import { useLocale } from '../i18n/locale'
import { text } from '../i18n/messages'
import { optionLabel } from '../i18n/options'
import { ContactHandoff, type ContactDraft } from './ContactHandoff'
import { ConnectInbox as Inbox } from './ConnectInbox'
import { CampaignDashboard } from '../insights/CampaignDashboard'
import { GmailConnection } from './GmailOutreach'
import { projectAsset } from './previewMode'
import { categories, goals } from './discoveryModel'
import { profileNameLimit, validProfile, type PartnerProfile } from './profileSession'
import { WatchInbox } from './Watch'
import './tabBar.css'

const tabs = ['discover', 'connect', 'profile'] as const
export type PartnerTab = typeof tabs[number]

// Orbit, linked speech bubbles and a profile with a small orbital accent.
function TabIcon({ id }: { id: PartnerTab }) {
  return <svg viewBox="0 0 28 28" width="26" height="26" fill="none" stroke="currentColor"
    strokeWidth="1.85" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {id === 'discover' ? <>
      <path d="M22.3 13.7a8.6 8.6 0 0 1-13.6 7.2M5.2 14A8.6 8.6 0 0 1 17 6" />
      <path d="M7.5 12C3 15.4 1.1 18.4 2.4 20.1c1.6 2 7.8.5 14.2-3.1 4.7-2.7 8.2-5.8 9-8.1M22 2.7v5.6M19.2 5.5h5.6" />
    </> : id === 'connect' ? <>
      <path d="M7.6 18H7l-4.1 2.8 1.2-5A7.6 7.6 0 0 1 10.4 4c3.1 0 5.4 1 6.9 3.2" />
      <path d="M10.2 16.3c0-3.6 3.4-6.7 7.6-6.7s7.6 3.1 7.6 6.7a6.6 6.6 0 0 1-2.1 4.9l.8 3.4-4.7-1.9a10 10 0 0 1-1.6.2c-4.2 0-7.6-3-7.6-6.6Z" />
      <path d="M15.1 16.4h.3m4.5 0h.3" strokeWidth="2.7" />
    </> : <>
      <circle cx="13.8" cy="8.5" r="4.8" />
      <path d="M4.6 21.3c.9-3.4 4.6-5.4 9.2-5.4s8.3 2 9.2 5.4c.8 3.8-19.2 3.8-18.4 0ZM23.5 8v4.6m-2.3-2.3h4.6" />
    </>}
  </svg>
}

export function PartnerTabs({ current }: { current: PartnerTab }) {
  const { locale, t } = useLocale()
  const dock = useRef<HTMLElement>(null)
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const resize = () => dock.current?.toggleAttribute('data-keyboard',
      viewport.scale === 1 && window.innerHeight - viewport.height > 120)
    resize()
    viewport.addEventListener('resize', resize)
    return () => viewport.removeEventListener('resize', resize)
  }, [])
  return <nav ref={dock} className="nb-tabs" aria-label={t('Navigare principală', 'Main navigation')}>
    {tabs.map(id => <a key={id} href={'#' + id} aria-current={current === id ? 'page' : undefined}>
      <TabIcon id={id} /><span>{text(locale, `nav.${id}`)}</span>
    </a>)}
  </nav>
}

export function ConnectView({ authenticated, contact, resume, visible = true }: { contact?: ContactDraft; authenticated: boolean; resume: string; visible?: boolean }) {
  const { locale, t } = useLocale()
  return <section className="nb-destination" aria-labelledby="nb-connect-title">
    <h1 id="nb-connect-title" tabIndex={-1} data-nb-focus>Connect</h1>
    {contact && <ContactHandoff key={JSON.stringify([contact.partner.id, contact.partner.name, authenticated])} {...contact} authenticated={authenticated}>
      {authenticated && <InternalContact partner={contact.partner} message={contact.message} eventDate={contact.brief.eventDate} />}
    </ContactHandoff>}
    {(authenticated || !contact) && <div className="nb-destination-panel">
      <div className="nb-destination-title"><TabIcon id="connect" />
        <h2>{authenticated ? t('Ofertele tale', 'Your offers') : t('Începe o colaborare', 'Start a partnership')}</h2>
      </div>
      {authenticated ? <Inbox visible={visible} /> : <>
        <p>{t('Găsește un partener în Descoperă. Din raportul lui poți pregăti o invitație.', 'Find a partner in Discover, then prepare an invitation from their report.')}</p>
        <p className="nb-small">{t('Ofertele private nu sunt disponibile în această sesiune. Nu se trimite niciun mesaj.', 'Private offers are unavailable in this session. No messages will be sent.')}</p>
      </>}
      <a className="nb-button nb-primary" href="#discover">{resume}</a>
    </div>}
    {authenticated && visible && <InternalInbox />}
    {visible && <CampaignDashboard key={authenticated ? 'owner' : 'preview'} preview={!authenticated} lang={locale} />}
    {authenticated && visible && <WatchInbox />}
  </section>
}

const rolesRo = {
  brand: {
    name: 'Brand', description: 'Companie, echipă sau festival',
    label: 'Numele brandului', niche: 'În ce domeniu activezi?',
    goal: 'Ce vrei să obții din parteneriat?',
  },
  artist: {
    name: 'Artist', description: 'Muzică sau spectacol live',
    label: 'Numele de scenă', niche: 'Ce tip de eveniment te interesează?',
    goal: 'Ce ai vrea să îți ofere un partener?',
  },
  creator: {
    name: 'Creator', description: 'Video, podcast sau postări',
    label: 'Numele canalului', niche: 'Despre ce creezi conținut?',
    goal: 'Ce urmărești cu următoarea campanie?',
  },
} as const

const rolesEn: Record<PartnerProfile['role'], Record<keyof typeof rolesRo.brand, string>> = {
  brand: {
    name: 'Brand', description: 'Company, team or festival',
    label: 'Brand name', niche: 'What industry are you in?',
    goal: 'What do you want from this partnership?',
  },
  artist: {
    name: 'Artist', description: 'Music or live performance',
    label: 'Stage name', niche: 'What kind of event interests you?',
    goal: 'What would you like a partner to offer?',
  },
  creator: {
    name: 'Creator', description: 'Videos, podcasts or posts',
    label: 'Channel name', niche: 'What is your content about?',
    goal: 'What is your goal for your next campaign?',
  },
}

function RoleArt({ role }: Pick<PartnerProfile, 'role'>) {
  return <svg className="nb-role-art" width="72" height="72" viewBox="0 0 72 72" fill="none" stroke="currentColor"
    strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.3" aria-hidden="true">
    <circle cx="36" cy="36" r="32" fill="#26054f" stroke="#e1c0ff" strokeOpacity=".36" strokeWidth="1" />
    {role === 'brand' ? <>
      <path d="M36 13 57 25 36 37 15 25Z" fill="#b88afe"/>
      <path d="M15 25 36 37V60L15 48Z" fill="#7303ef"/>
      <path d="M36 37 57 25V48L36 60Z" fill="#420594"/>
      <path d="M26 19 47 31V43" stroke="#efe1fe"/>
    </> : role === 'artist' ? <>
      <circle cx="36" cy="36" r="21" fill="#7303ef" strokeOpacity=".4"/>
      <path d="M12 33v6m8-13v20m8-16v12m8-24v36m8-29v22m8-17v12m8-9v6" strokeWidth="4.3"/>
    </> : <>
      <rect x="11" y="24" width="42" height="30" rx="7" transform="rotate(-13 32 39)" fill="#5206a2" strokeOpacity=".6"/>
      <rect x="18" y="18" width="42" height="32" rx="7" transform="rotate(7 39 34)" fill="#7303ef"/>
      <path d="m35 27 10 8-11 5Z" fill="currentColor"/>
    </>}
    <path d="M57 7v11m-5.5-5.5h11" stroke="#dfc6ff"/>
  </svg>
}

type ProfileProps = {
  profile: PartnerProfile | null
  storageFailed?: boolean
  onSave: (value: PartnerProfile | null) => void
  onSkip: () => void
  welcome: boolean
  showMail: boolean
  resume: string
}

export function ProfileView({ profile, storageFailed, onSave, onSkip, welcome, showMail, resume }: ProfileProps) {
  const { locale, t } = useLocale()
  const roles = locale === 'en' ? rolesEn : rolesRo
  const [draft, setDraft] = useState<PartnerProfile | null>(profile)
  const [editing, setEditing] = useState(!profile)
  const [invalid, setInvalid] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  function edit(value: PartnerProfile | null) {
    setInvalid(false)
    setEditing(true)
    setDraft(value)
    title.current?.focus()
  }
  const role = draft && roles[draft.role]
  return <section className="nb-destination nb-profile" aria-labelledby="nb-profile-title">
    <div>
      {editing && <p className="nb-kicker">{text(locale, draft ? 'profile.step2' : 'profile.step1')}</p>}
      <h1 id="nb-profile-title" ref={title} tabIndex={-1} data-nb-focus>
        {!editing ? t('Profilul tău', 'Your profile') : !draft ? text(locale, 'profile.title') : t('Completează profilul', 'Complete your profile')}
      </h1>
      {editing && <p>{!draft ? text(locale, 'profile.help')
        : welcome ? t('Pornim căutarea cu nișa și obiectivul tău. Le poți schimba oricând.', 'Your search starts with your niche and goal. You can change them at any time.') : t('Poți aplica nișa și obiectivul în Descoperă.', 'You can apply your niche and goal in Discover.')}</p>}
      {storageFailed && <p role="status" className="nb-alert">{t('Browserul a blocat salvarea. Schimbarea e valabilă doar până reîncarci pagina.', 'Your browser blocked saving. Changes will be lost on reload.')}</p>}
    </div>
    {!editing && profile ? <>
      <div className="nb-destination-panel">
        <div className="nb-role-tile">
          <RoleArt role={profile.role}/>
          <div><h2>{profile.name}</h2><p>{roles[profile.role].name}</p></div>
        </div>
        <dl className="nb-profile-summary">
          <div><dt>{t('Nișă', 'Niche')}</dt><dd>{optionLabel(locale, profile.category)}</dd></div>
          <div><dt>{t('Obiectiv', 'Goal')}</dt><dd>{optionLabel(locale, profile.goal)}</dd></div>
        </dl>
        <button className="nb-button" type="button" onClick={() => edit(profile)}><Pencil size={17} aria-hidden="true"/> {text(locale, 'profile.change')}</button>
        <p className="nb-small">{t('Profil local pentru această filă. Nu se sincronizează cu contul. Editarea nu schimbă ofertele în lucru.', 'This profile stays in this tab. It does not sync to your account or change offers in progress.')}</p>
        <button type="button" className="nb-prompt-link" onClick={() => { onSave(null); edit(null) }}>{t('Șterge profilul local', 'Delete local profile')}</button>
      </div>
      <a className="nb-button nb-primary" href="#discover">{resume} <ArrowRight size={18} aria-hidden="true" /></a>
    </> : draft && role ? <form className="nb-destination-panel" onSubmit={event => {
      event.preventDefault()
      const value = validProfile(draft)
      if (!value) {
        setInvalid(true)
        event.currentTarget.querySelector('input')?.focus()
        return
      }
      onSave(value)
      setEditing(false)
      title.current?.focus()
    }}>
      <button className="nb-role-tile" type="button" onClick={() => edit(null)}>
        <RoleArt role={draft.role}/><span><strong>{role.name}</strong><small>{t('Schimbă rolul', 'Change role')}</small></span><ChevronRight aria-hidden="true" />
      </button>
      <label>{role.label}
        <input className="nb-input" required value={draft.name} maxLength={profileNameLimit} autoComplete="off"
          aria-invalid={invalid} aria-describedby={invalid ? 'nb-invalid-name' : undefined}
          onChange={event => { setInvalid(false); setDraft({ ...draft, name: event.target.value }) }}/>
      </label>
      {invalid && <p id="nb-invalid-name" role="alert" className="nb-alert">{t(`Scrie un nume de cel mult ${profileNameLimit} de caractere, nu doar spații.`, `Enter a name of up to ${profileNameLimit} characters, not just spaces.`)}</p>}
      <label>{role.niche}
        <select className="nb-input" value={draft.category} onChange={event => setDraft({ ...draft, category: event.target.value })}>
          {categories.map(category => <option key={category} value={category}>{optionLabel(locale, category)}</option>)}
        </select>
      </label>
      <label>{role.goal}
        <select className="nb-input" value={draft.goal} onChange={event => setDraft({ ...draft, goal: event.target.value })}>
          {goals.map(goal => <option key={goal} value={goal}>{optionLabel(locale, goal)}</option>)}
        </select>
      </label>
      <p className="nb-small">{t('Profilul se păstrează în această filă, inclusiv după reîncărcare. Numele și rolul nu ajung la Gemini sau la parteneri.', 'Your profile stays in this tab, even after reloading. We do not send your name or role to Gemini or partners.')}</p>
      <button className="nb-button nb-primary" type="submit">{welcome ? t('Salvează și continuă', 'Save and continue') : text(locale, 'profile.save')} <ArrowRight size={18} aria-hidden="true" /></button>
    </form> : <div className="nb-role-list">
      {(Object.keys(roles) as PartnerProfile['role'][]).map(key =>
        <button type="button" key={key} className="nb-role-tile" onClick={() => edit(
          profile?.role === key ? profile : { role: key, name: '', category: categories[0], goal: goals[0] },
        )}>
          {key === 'artist' && <img className="nb-role-photo" src={projectAsset('festival.webp')} decoding="async" alt="" onError={e => { e.currentTarget.hidden = true }} />}
          <RoleArt role={key}/>
          <span><strong>{roles[key].name}</strong><small>{roles[key].description}</small></span>
          <ChevronRight size={22} aria-hidden="true" />
        </button>)}
    </div>}
    {editing && (profile ? <button className="nb-prompt-link" type="button" onClick={() => { setEditing(false); setDraft(profile) }}>{text(locale, 'shared.cancel')}</button>
      : welcome ? <button type="button" className="nb-prompt-link" onClick={onSkip}>{text(locale, 'profile.skip')}</button>
      : <a className="nb-prompt-link" href="#discover">{resume}</a>)}
    {showMail && <ArtistBookingEditor />}
    {showMail && <GmailConnection />}
  </section>
}
