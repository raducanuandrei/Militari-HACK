import { portable } from './runtime'
import { useState, useEffect, useEffectEvent } from 'react'
import {
  ArrowRight,
  ShieldCheck,
  Music2,
  Building2,
  Tent,
  HelpCircle,
  Radio,
  BarChart3,
  Sparkles,
} from 'lucide-react'
import { SynqMark } from './components/SynqMark'
import './styles/editorial.css'
import { demoDataset as data } from './data/demo/dataset'
import './portal.css'

import { profiles, roles, type Role } from './data/demo/profiles'
import { Modal } from './hub/Common'
import { events, ranking } from './hub/model'
export type Profile = { role: Role; name: string; auth: boolean; demoLanguage?: 'ro' | 'en'; listingInvitationPending?: boolean }
const icons = [Building2, Music2, Tent]
const names = roles.map((role) => profiles[role].name)

const info: Record<string, string> = {
  Despre:
    'SYNQ ajută brandurile, artiștii și festivalurile să compare oportunități de colaborare și să pregătească o propunere.',
  Festivaluri: events.join(' · '),
  Parteneri: ranking('emv', '', 0, '')
    .map((r) => r.name)
    .join(' · '),
  Ajutor:
    'Alege un profil, citește exemplul și verifică datele. Compară ofertele și salvează propunerea în Campanii. În demo nu ai nevoie de parolă. Pentru conturile conectate, crearea contului și recuperarea parolei se gestionează prin Auth0.',
}
export function Portal({ initialRole, enter }: { initialRole?: Role; enter: (p: Profile) => void }) {
  const [role, setRole] = useState(() =>
    Math.max(
      0,
      roles.findIndex(
        (r) => r === (initialRole ?? (!portable ? sessionStorage.getItem('deal-role') : null)),
      ),
    ),
  )
  const [auth, setAuth] = useState({ mode: portable ? 'demo' : 'loading', name: '' })
  const [demoLanguage, setDemoLanguage] = useState<'ro' | 'en'>(() => {
    try { return localStorage.getItem('synq:demo-match-language') === 'en' ? 'en' : 'ro' }
    catch { return 'ro' }
  })
  const enterNewAccount = useEffectEvent((name: string) => {
    enter({ name, role: roles[role], auth: true, listingInvitationPending: true })
  })
  useEffect(() => {
    if (portable) return
    const controller = new AbortController()
    fetch('/api/v1/session', { credentials: 'same-origin', cache: 'no-store', signal: controller.signal })
      .then(async r => {
        if (!r.ok) throw new Error('Session unavailable')
        const result = await r.json()
        if (!['demo', 'login', 'user'].includes(result.mode)) throw new Error('Invalid session')
        return result
      })
      .then(result => {
        if (controller.signal.aborted) return
        if (result.mode === 'user' && result.listingInvitationPending === true) {
          // A verified signup already completed Auth0. Enter without a second login prompt.
          enterNewAccount(result.name)
        } else setAuth(result)
      })
      .catch(() => { if (!controller.signal.aborted) setAuth({ mode: 'error', name: '' }) })
    return () => controller.abort()
  }, [])
  const [about, setAbout] = useState('')
  const displayName = auth.name || (auth.mode === 'demo' ? names[role] : 'Contul tău SYNQ')
  return (
    <div className="landing synq-editorial-login" data-mode={auth.mode} data-role={roles[role]}>
      <div className="festival-bg" aria-hidden />
      {about && (
        <Modal title={about} close={() => setAbout('')}>
          <p>{info[about]}</p>
        </Modal>
      )}
      <header className="topbar__inner">
        <span className="logo synq-login-mark" aria-label="SYNQ"><SynqMark /><span>synq</span></span>
        <div className="login-nav">
          {Object.keys(info).map((k) => (
            <button key={k} onClick={() => setAbout(k)}>
              {k === 'Ajutor' && <HelpCircle size={16} />}
              {k}
            </button>
          ))}
        </div>
        <span className="demo-pill synq-login-state">
          {auth.mode === 'user' && <i aria-hidden="true" />}
          {auth.mode === 'demo' ? data.label : auth.mode === 'user' ? 'Cont conectat' : 'Acces privat'}
        </span>
      </header>
      <main className="entry">
        <div className="pitch">
          <p className="kicker">
            <span /> BRAND PARTNERSHIPS
          </p>
          <h1>
            {['Din brief în', 'Scena ta,', 'Festivalul tău,'][role]}
            <br />
            {['propunere.', 'oferta ta.', 'sponsorii tăi.'][role]}
          </h1>
          <p className="pitch-desc">{profiles[roles[role]].description}</p>
          <div className="selling">
            <span>
              <Sparkles />
              Potriviri după brief
            </span>
            <span>
              <Radio />
              Drepturi și exclusivitate
            </span>
            <span>
              <BarChart3 />
              Valoare media și ROI
            </span>
          </div>
        </div>
        <section className="access stack">
          <p className="kicker">
            <span aria-hidden="true" /> SPAȚIU DE LUCRU
          </p>
          <h2>{auth.mode === 'demo' ? 'Alege un profil' : 'Acces în cont'}</h2>
          {auth.mode === 'demo' && (
            <div className="synq-demo-language">
              <span>{demoLanguage === 'ro' ? 'Limba potrivirilor demo' : 'Demo match language'}</span>
              <div className="synq-lang" role="group"
                aria-label={demoLanguage === 'ro' ? 'Limba potrivirilor demo' : 'Demo match language'}>
                {(['ro', 'en'] as const).map(item => (
                  <button type="button" key={item} lang={item} aria-pressed={demoLanguage === item}
                    onClick={() => {
                      setDemoLanguage(item)
                      try { localStorage.setItem('synq:demo-match-language', item) } catch { /* optional */ }
                    }}>{item.toUpperCase()}</button>
                ))}
              </div>
            </div>
          )}
          <div className="roles">
            {roles.map((r, i) => {
              const Icon = icons[i]
              return (
                <button
                  key={r}
                  aria-pressed={i === role}
                  onClick={() => {
                    setRole(i)
                    if (!portable) sessionStorage.setItem('deal-role', r)
                  }}
                >
                  <Icon size={20} />
                  {r}
                </button>
              )
            })}
          </div>
          <div className="identity">
            <b>{auth.mode === 'demo' || auth.name ? displayName.slice(0, 2).toUpperCase() : <ShieldCheck size={19} aria-hidden />}</b>
            <span>
              {displayName}
              <small>{auth.mode === 'demo' ? 'Profil demonstrativ' : roles[role]}</small>
            </span>
          </div>
          <button
            className="btn btn--primary"
            disabled={auth.mode === 'loading'}
            onClick={() =>
              auth.mode === 'login'
                ? location.assign('/api/v1/login')
                : auth.mode === 'error'
                  ? location.reload()
                  : enter({ name: auth.name || names[role], role: roles[role], auth: auth.mode === 'user', demoLanguage })
            }
          >
            {auth.mode === 'login'
              ? 'Continuă cu Auth0'
              : auth.mode === 'error'
                ? 'Reîncearcă'
                : 'Intră în SYNQ'}
            <ArrowRight size={20} />
          </button>
          {auth.mode === 'login' && (
            <a href="/api/v1/login" className="hint">
              Cont nou sau parolă uitată? Continuă prin Auth0
            </a>
          )}
          <p className="note">
            <ShieldCheck size={17} />
            {auth.mode === 'error' ? 'Serviciul de acces nu răspunde.' : 'Nicio propunere nu se trimite automat.'}
          </p>
        </section>
      </main>
    </div>
  )
}
