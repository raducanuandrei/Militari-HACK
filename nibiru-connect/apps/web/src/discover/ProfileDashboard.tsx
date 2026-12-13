import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ClipboardList, Download, LogOut, ShieldCheck, Trash2, Unplug, UserRound, Users, Wallet } from 'lucide-react'
import { connectRequest, eur } from '../connect/memberDeals'
import { download } from '../hub/model'
import { parseFee, pick, type Language } from './model'
import './profileDashboard.css'

const navigation = [
  ['identity', UserRound, ['Identitate', 'Identity']],
  ['team', Users, ['Echipă și acces', 'Team and access']],
  ['listing', ClipboardList, ['Listarea în SYNQ', 'SYNQ listing']],
  ['integrations', Unplug, ['Integrări', 'Integrations']],
  ['budget', Wallet, ['Buget și documente', 'Budget and documents']],
  ['security', ShieldCheck, ['Securitate și activitate', 'Security and activity']],
] as const
const sourceLabels = [['Video scurt','Short video'],['Rețele sociale','Social networks'],['Acces RFID','RFID access'],['Magazin afiliat','Affiliate shop']] as const
const eventLabels = { team: ['Echipa demo actualizată','Demo team updated'], sources: ['Integrările demo actualizate','Demo integrations updated'], budget: ['Bugetul de planificare actualizat','Planning budget updated'] } as const
type Section = typeof navigation[number][0]
type Access = 'reader' | 'editor'
type Member = { id: string; name: string; access: Access }
type EventKey = keyof typeof eventLabels
type LocalPlan = { budget: number | null; team: Member[]; sources: boolean[]; events: EventKey[] }
const empty = ():LocalPlan => ({budget:null,team:[],sources:sourceLabels.map(()=>false),events:[]})
function readPlan(key: string): LocalPlan {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null') as LocalPlan | null
    if (!data) return empty()
    return {
      budget: Number.isSafeInteger(data.budget) && data.budget! >= 0 && data.budget! <= 1_000_000_000 ? data.budget : null,
      team: Array.isArray(data.team) ? data.team.filter(m => m && typeof m.id === 'string' && typeof m.name === 'string' && ['reader','editor'].includes(m.access)).slice(0,12) : [],
      sources: sourceLabels.map((_,i)=>data.sources?.[i] === true),
      events: Array.isArray(data.events) ? data.events.filter(k=>Object.hasOwn(eventLabels,k)).slice(0,20) : [],
    }
  } catch { return empty() }
}

export function ProfileDashboard({ lang, viewer, name, role, listed, draft, focusListing, preferences, identity, listing }:{
  lang: Language; viewer:string; name:string; role:string; listed:boolean; draft:boolean; focusListing?:boolean
  preferences?:ReactNode; identity:ReactNode; listing:ReactNode
}) {
  const t = (ro:string,en:string) => pick(lang,[ro,en])
  const key = 'synq:profile:planning:v1:' + viewer
  const [settings, setSettings] = useState(()=>readPlan(key))
  const [active, select] = useState<Section>(focusListing ? 'listing' : 'identity')
  const [budget, setBudget] = useState(() => settings.budget === null ? '' : (settings.budget/100).toFixed(2))
  const [member, setMember] = useState('')
  const [access, setAccess] = useState<Access>('reader')
  const [saved, setSaved] = useState('')
  const [stats, setStats] = useState<{count:number; total:number}>()
  const areas = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const request = new AbortController()
    void connectRequest<{viewer:string; dossiers:{status:string; terms:{feeCents:number}}[]}>('dossiers',undefined,request.signal)
      .then(data => {
        if(request.signal.aborted || data.viewer !== viewer || !Array.isArray(data.dossiers)) return
        const agreed = data.dossiers.filter(d=>d.status==='agreed' && Number.isSafeInteger(d.terms?.feeCents) && d.terms.feeCents >= 0)
        const total = agreed.reduce((sum,d)=>sum+d.terms.feeCents,0)
        if (Number.isSafeInteger(total)) setStats({count:agreed.length,total})
      }).catch(()=>{})
    return ()=>request.abort()
  },[viewer])
  useEffect(()=>{ if(focusListing) select('listing') },[focusListing])
  function move(section:Section) {
    select(section)
    const target = areas.current?.querySelector<HTMLElement>('[data-profile-section="'+section+'"]')
    target?.scrollIntoView({block:'start'})
    if (section==='listing') target?.querySelector('form')?.focus({preventScroll:true})
    else target?.focus({preventScroll:true})
  }
  function update(patch:Partial<LocalPlan>, kind:EventKey) {
    const next = {...settings,...patch,events:[kind,...settings.events].slice(0,20)}
    setSettings(next)
    try { localStorage.setItem(key,JSON.stringify(next));setSaved(eventLabels[kind][lang==='ro'?0:1]) }
    catch { setSaved(t('Schimbare păstrată doar până la reîncărcare.','This change lasts until the page reloads.')) }
  }
  const accessLabel = (k:Access) => k==='editor' ? t('Editor','Editor') : t('Cititor','Reader')
  const chooseRole = (value:Access,onChange:(value:Access)=>void,label:string) =>
    <select aria-label={label} value={value} onChange={event=>onChange(event.target.value==='editor'?'editor':'reader')}>
      {(['reader','editor'] as const).map(k=><option key={k} value={k}>{accessLabel(k)}</option>)}
    </select>
  const fee = parseFee(budget)
  const metrics = [
    [t('Dosare agreate','Agreed dossiers'),stats?.count ?? '—'],
    [t('Buget planificat','Planned budget'),settings.budget === null ? '—' : eur(settings.budget,lang)],
    [t('Valoare agreată','Agreed value'),stats ? eur(stats.total,lang) : '—'],
    [t('Listarea în SYNQ','SYNQ listing'),listed ? t('Publicată','Published') : draft ? t('Ciornă','Draft') : t('Nepublicată','Unpublished')],
  ]
  const validTeam = !!member.trim() && settings.team.length < 12 && !settings.team.some(m=>m.name.toLocaleLowerCase()===member.trim().toLocaleLowerCase())
  const initials = name.trim().split(/\s+/).slice(0,2).map(n=>Array.from(n)[0]).join('').toUpperCase() || 'S'
  return <div className="profile-dashboard">
    <nav className="profile-menu" aria-label={t('Cont și profil','Account and profile')}>
      <p className="sd-overline">{t('CONT ȘI PROFIL','ACCOUNT AND PROFILE')}</p>
      {navigation.map(([section,Icon,labels])=><button type="button" key={section} aria-current={active===section?'location':undefined} onClick={()=>move(section)}>
        <Icon size={17} aria-hidden />{labels[lang==='ro'?0:1]}
      </button>)}
      <a href="/api/v1/logout"><LogOut size={17} aria-hidden />{t('Ieși din sesiune','Sign out')}</a>
    </nav>
    <div ref={areas} className="profile-body">
      <header className="profile-hero">
        <div className="profile-person"><span aria-hidden>{initials}</span><div><h2>{name}</h2><p>{role} · {t('Cont SYNQ','SYNQ account')}</p></div></div>
        <dl className="profile-metrics">{metrics.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
      </header>
      <div className="profile-cards">
        <section className="profile-card sd-panel sd-stack" data-profile-section="identity" tabIndex={-1}>{identity}</section>
        <section className="profile-card sd-panel sd-stack" data-profile-section="team" tabIndex={-1}>
          <h2><Users size={19} aria-hidden />{t('Echipă și acces','Team and access')}</h2>
          <div className="profile-row"><b>{name}</b><span>{t('Contul tău','Your account')}</span></div>
          {settings.team.map(m=><div className="profile-row" key={m.id}>
            <span>{m.name}</span><div className="profile-actions">
              {chooseRole(m.access,value=>update({team:settings.team.map(x=>x.id===m.id ? {...x,access:value}:x)},'team'),t('Rol demo pentru ','Demo role for ')+m.name)}
              <button type="button" className="sd-action" aria-label={t('Elimină ','Remove ')+m.name} onClick={()=>update({team:settings.team.filter(x=>x.id!==m.id)},'team')}><Trash2 size={16} aria-hidden /></button>
            </div>
          </div>)}
          <form className="sd-stack" onSubmit={event=>{event.preventDefault();if(!validTeam)return
            update({team:[...settings.team,{id:crypto.randomUUID(),name:member.trim(),access}]},'team');setMember('')
          }}>
            <div className="profile-actions profile-member">
              <input aria-label={t('Nume membru demo','Demo member name')} placeholder={t('Nume membru demo','Demo member name')} maxLength={70} value={member} onChange={event=>setMember(event.target.value)} />
              {chooseRole(access,setAccess,t('Rol membru demo','Demo member role'))}
            </div>
            <button type="submit" className="sd-action" disabled={!validTeam}>{t('Adaugă membru demo','Add demo member')}</button>
          </form>
          <p className="sd-note">{t('Simulare pe acest dispozitiv. Nu se trimit invitații și nu se acordă acces real.','Device-only simulation. No invitations are sent and no actual access is granted.')}</p>
        </section>
        <section className="profile-listing" data-profile-section="listing" tabIndex={-1}>{listing}</section>
        <section className="profile-card sd-panel sd-stack" data-profile-section="integrations" tabIndex={-1}>
          <h2><Unplug size={19} aria-hidden />{t('Integrări','Integrations')}</h2>
          <p className="sd-note">{t('Surse simulate. Niciun cont extern nu este conectat.','Simulated sources. No external accounts are connected.')}</p>
          {sourceLabels.map((labels,i)=><div className="profile-row" key={labels[0]}><span>{labels[lang==='ro'?0:1]}</span>
            <button type="button" className={'sd-action'+(settings.sources[i]?' sd-primary':'')} aria-pressed={settings.sources[i]} aria-label={labels[lang==='ro'?0:1]}
              onClick={()=>update({sources:settings.sources.map((value,j)=>j===i?!value:value)},'sources')}>
              {settings.sources[i]?t('Activat','Enabled'):t('Dezactivat','Disabled')}
            </button></div>)}
          <p className="sd-note">{t('Surse active în simulare:','Simulated sources enabled:')} {settings.sources.filter(Boolean).length}</p>
          <button type="button" className="sd-action" onClick={()=>download('synq-integrari-demo.json',JSON.stringify({mode:'demo',sources:settings.sources.map((enabled,i)=>({name:sourceLabels[i][1],enabled}))},null,2),'application/json')}><Download size={16} aria-hidden />{t('Exportă configurația JSON','Export JSON configuration')}</button>
        </section>
        <section className="profile-card sd-panel sd-stack" data-profile-section="budget" tabIndex={-1}>
          <h2><Wallet size={19} aria-hidden />{t('Buget și documente','Budget and documents')}</h2>
          <p className="sd-note">{t('Buget orientativ salvat doar pe acest dispozitiv. Tarifele agreate nu reprezintă plăți.','The planning budget is saved only on this device. Agreed fees are not payments.')}</p>
          <form className="sd-stack" onSubmit={event=>{event.preventDefault();if(fee!==undefined) update({budget:fee},'budget')}}>
            <label>{t('Buget planificat (€)','Planned budget (€)')}<input maxLength={12} inputMode="decimal" value={budget} aria-invalid={fee===undefined} onChange={event=>setBudget(event.target.value)} /></label>
            <button type="submit" className="sd-action" disabled={fee===undefined || fee===settings.budget}>{t('Actualizează bugetul','Update budget')}</button>
          </form>
          <p className="sd-note">{t('Ciornele reale pornesc din ofertele acceptate. Mostra nu este o factură fiscală.','Contract drafts use accepted offers. The sample is not a tax invoice.')}</p>
          <div className="profile-actions">
            <a className="sd-action sd-primary" href="#campaigns">{t('Dosare și contracte','Dossiers and contracts')}</a>
            <button type="button" className="sd-action" onClick={()=>download('SYNQ-factura-demo.txt','SYNQ\nMOSTRĂ DEMO / SAMPLE ONLY\nFără valoare fiscală · Not a tax invoice\n\nEmitent / Issuer: …\nBeneficiar / Customer: …\nServiciu / Service: …\nValoare / Amount: …\n')}><Download size={16} aria-hidden />{t('Factură demo','Sample invoice')}</button>
          </div>
        </section>
        <section className="profile-card sd-panel sd-stack profile-full" data-profile-section="security" tabIndex={-1}>
          <div className="profile-row"><h2><ShieldCheck size={19} aria-hidden />{t('Securitate și activitate','Security and activity')}</h2>
            <a className="sd-action" href="/api/v1/logout">{t('Închide sesiunea','End session')}</a></div>
          <p className="sd-note">{t('Istoricul de aici include doar modificările locale din acest dashboard, nu autentificările din cont.','This shows local dashboard changes only, not account sign-in history.')}</p>
          {settings.events.length ? <ul className="profile-events">{settings.events.map((event,i)=><li key={i}>{eventLabels[event][lang==='ro'?0:1]}</li>)}</ul> : <p>{t('Nicio modificare locală încă.','No local changes yet.')}</p>}
          <span className="profile-sr" role="status">{saved}</span>
        </section>
        {preferences && <div className="profile-full profile-preferences">{preferences}</div>}
      </div>
    </div>
  </div>
}
