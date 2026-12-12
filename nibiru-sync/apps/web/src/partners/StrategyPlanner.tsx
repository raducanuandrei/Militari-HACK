import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronRight, Coins, Gift, Megaphone, Package, Store, Tickets, Video } from 'lucide-react'
import { asDiscovery, categories, goals, interestsByKind, liveMarkets, type Brief, type LiveMarket, type Partner } from './discoveryModel'
import { parseEuroCents } from './economics'
import { PartnerArt } from './LiveLoading'
import { projectAsset, STATIC_PREVIEW } from './previewMode'
import { breakEven, catalogCriteria, compareStrategies, initialPlan, resources, windows, type Plan, type Strategy } from './strategy'
import './strategy.css'

const icons = { distribution: Store, event: Tickets, creator: Video, sponsor: Coins, series: Megaphone, goods: Package, service: Gift }

function Price({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  const invalid = !!value && parseEuroCents(value) === null
  return <label>{label}
    <input className="nb-input" type="text" inputMode="decimal" autoComplete="off" maxLength={11} placeholder="Necunoscut"
      value={value} onChange={event => change(event.target.value)} aria-invalid={invalid}/>
    {invalid && <span className="nb-alert">Introdu o sumă între 0 și 10.000.000 €, cu cel mult două zecimale.</span>}
  </label>
}

function PlannerForm({ plan, setPlan, proceed }: { plan: Plan; setPlan: (p: Plan) => void; proceed: () => void }) {
  function field(key: keyof Plan) {
    return { value: String(plan[key]), onChange: (event: { target: { value: string } }) => setPlan({ ...plan, [key]: event.target.value }) }
  }
  return <form className="nb-plan-fields" onSubmit={event => {
    event.preventDefault()
    if (plan.audience.trim() && (!plan.budgetEur || parseEuroCents(plan.budgetEur) !== null)) proceed()
    else event.currentTarget.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()
  }}>
    <fieldset className="nb-segments">
      <legend className="sr-only">Obiectiv</legend>
      {goals.map(goal => <label key={goal}><input type="radio" name="planGoal" checked={goal === plan.goal}
        onChange={() => setPlan({ ...plan, goal })}/><span>{goal}</span></label>)}
    </fieldset>
    <label>Pentru cine?
      <input className="nb-input" required autoComplete="off" maxLength={240} placeholder="Ex. Alergători amatori" {...field('audience')}
        aria-invalid={!!plan.audience && !plan.audience.trim()}/>
      {!!plan.audience && !plan.audience.trim() && <span className="nb-alert">Descrie publicul în câteva cuvinte.</span>}
    </label>
    <label>Nișă<select className="nb-input" {...field('category')}>{categories.map(value => <option key={value}>{value}</option>)}</select></label>
    <div className="nb-plan-pair">
      <label>Piață<select className="nb-input" {...field('market')}>{Object.entries(liveMarkets).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></label>
      <label>Interval<select className="nb-input" {...field('horizon')}>{windows.map(value => <option key={value}>{value}</option>)}</select></label>
    </div>
    <label>Oraș (opțional)<input className="nb-input" placeholder="Ex. Cluj-Napoca" autoComplete="off" maxLength={100} {...field('city')}/></label>
    <label className="nb-plan-online"><input type="checkbox" checked={plan.onlineOnly} onChange={event => setPlan({ ...plan, onlineOnly: event.target.checked })}/>Doar colaborări online</label>
    <label>Ce poți oferi?<select className="nb-input" {...field('resource')}>{resources.map(value => <option key={value}>{value}</option>)}</select></label>
    <label>Detalii (opțional)<textarea className="nb-input" placeholder="Ex. Mostre pentru o degustare" rows={2} maxLength={500} {...field('contribution')}/></label>
    <Price label="Buget maxim în € (opțional)" value={plan.budgetEur} change={budgetEur => setPlan({ ...plan, budgetEur })}/>
    <p className="nb-small">Compari scenarii în browser. Nu trimitem brief-ul la Gemini sau partenerilor.</p>
    <button className="nb-button nb-primary">Compară variantele <ArrowRight size={18} aria-hidden="true"/></button>
  </form>
}

function RouteRail({ routes, selected, select, category }: { routes: Strategy[]; selected: number; select: (i: number) => void; category: string }) {
  const ref = useRef<HTMLDivElement>(null)
  function jump(index: number) {
    const rail = ref.current
    const card = rail?.children.item(index)
    if (!rail || !(card instanceof HTMLElement)) return
    rail.scrollTo({ left: card.offsetLeft - (rail.clientWidth - card.offsetWidth) / 2, behavior: 'instant' })
    select(index)
  }
  const position = useEffectEvent(() => jump(selected))
  useLayoutEffect(() => {
    const rail = ref.current
    if (!rail) return
    const observer = new ResizeObserver(() => { if (rail.clientWidth) position() })
    observer.observe(rail)
    return () => observer.disconnect()
  }, [])

  return <div className="nb-carousel nb-plan-rail" role="region" aria-label="Variante de parteneriat" aria-roledescription="carusel">
    <div className="nb-plan-nav">
      <button type="button" className="nb-arrow" aria-label="Varianta anterioară" disabled={!selected} onClick={() => jump(selected - 1)}><ArrowLeft size={18} aria-hidden="true"/></button>
      <span aria-live="polite" aria-atomic="true">Scenariu propus · {selected + 1} / {routes.length}<span className="sr-only"> {routes[selected].title}</span></span>
      <button type="button" className="nb-arrow" aria-label="Varianta următoare" disabled={selected === routes.length - 1} onClick={() => jump(selected + 1)}><ArrowRight size={18} aria-hidden="true"/></button>
    </div>
    <div className="nb-shortlist" ref={ref} tabIndex={0} role="group" aria-label="Glisează sau folosește tastele săgeată"
      onKeyDown={event => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        jump(selected + (event.key === 'ArrowLeft' ? -1 : 1))
      }} onScroll={event => {
        const rail = event.currentTarget
        if (!rail.clientWidth) return
        const center = rail.scrollLeft + rail.clientWidth / 2
        const i = Array.from(rail.children).findIndex(child => child instanceof HTMLElement && Math.abs(child.offsetLeft + child.offsetWidth / 2 - center) <= child.offsetWidth / 2)
        if (i !== -1) select(i)
      }}>
      {routes.map((item, index) => {
        const Icon = icons[item.id]
        const festival = (item.id === 'event' || item.id === 'sponsor') && category === 'Muzică și festivaluri'
        return <article className="nb-partner" data-current={selected === index} key={item.id}>
          <div className="nb-partner-header">
            <PartnerArt index={index} category={item.id === 'distribution' ? 'retail' : ''}/>
            {festival && <img className="nb-photo" src={projectAsset('festival.webp')} decoding="async" alt="" onError={event => { event.currentTarget.hidden = true }}/>}
            <div className="nb-partner-banner"><Icon aria-hidden="true" size={30}/><h2>{item.title}</h2></div>
          </div>
          <div className="nb-partner-body">
            <p>{item.action}</p>
            <p className="nb-small"><strong>Avantaj:</strong> {item.why}</p>
            {item.constraint && <p className="nb-alert">{item.constraint}</p>}
          </div>
        </article>
      })}
    </div>
  </div>
}

function Thresholds({ routes, cap }: { routes: Strategy[]; cap: string }) {
  const [margin, setMargin] = useState('')
  const [costs, setCosts] = useState<Record<string, string>>({})
  const ceiling = parseEuroCents(cap)
  return <details className="nb-sources nb-plan-thresholds">
    <summary>Câți clienți acoperă costul? <ChevronRight size={16} aria-hidden="true"/></summary>
    <p>Cost complet împărțit la marja pe client, rotunjit în sus. Plafonul nu este un cost. Codurile folosite nu demonstrează singure vânzări suplimentare.</p>
    <Price label="Marjă pe client nou (€)" value={margin} change={setMargin}/>
    {routes.filter(item => !item.constraint).map(item => {
      const cost = costs[item.id] ?? ''
      const cents = parseEuroCents(cost)
      const clients = breakEven(cost, margin)
      return <div key={item.id}>
        <Price label={item.title + ' · cost complet (€)'} value={cost} change={value => setCosts({ ...costs, [item.id]: value })}/>
        <p aria-live="polite">{clients === null ? 'Nu se poate calcula fără cost și marjă pozitivă.' : 'Clienți suplimentari necesari: ' + clients.toLocaleString('ro-RO')}</p>
        {ceiling !== null && cents !== null && cents > ceiling && <p className="nb-alert">Costul depășește bugetul tău.</p>}
      </div>
    })}
  </details>
}

// A precedent is not a sponsorship offer. Keep the comparison funnel read-only
// even for signed-in owners; explicitly search the same catalog as Discover.
function Examples({ plan, route, interest, edit }: { plan: Plan; route: Strategy; interest: string; edit: (interest: string) => void }) {
  const [examples, setExamples] = useState<Partner[] | null>(null)
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return
    const body = catalogCriteria(plan, route, interest)
    if (!body) return
    setPending(true)
    setExamples(null)
    setError('')
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 15000)
    try {
      let raw: unknown
      if (STATIC_PREVIEW) {
        const { discoverPages } = await import('./pagesCatalog')
        raw = await discoverPages(body, controller.signal)
      } else {
        const response = await fetch('/api/v1/partners/discover', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body), signal: controller.signal, cache: 'no-store',
        })
        if (!response.ok) throw new Error()
        raw = await response.json()
      }
      const result = asDiscovery(raw)
      if (result.mode !== 'catalog') throw new Error()
      setExamples(result.partners)
    } catch {
      setError('Catalogul nu este disponibil acum. Reîncearcă sau revino la comparație.')
    } finally {
      clearTimeout(timeout)
      request.current = null
      setPending(false)
    }
  }

  return <>
    <p className="nb-live-note nb-small">{route.title} · România · {plan.category} · {plan.goal}</p>
    <form className="nb-plan-fields" onSubmit={search}>
      <label>{route.target === 'brand' ? 'Domeniul brandului' : 'Tema conținutului'}
        <select className="nb-input" value={interest} disabled={pending} onChange={event => { setExamples(null); setError(''); edit(event.target.value) }}>
          <option value="">Toate</option>
          {route.target && interestsByKind[route.target].map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <p className="nb-small">Folosim doar tipul, nișa, obiectivul și filtrul ales. Un precedent nu confirmă interesul, orașul, termenul sau bugetul.</p>
      <button className="nb-button nb-primary" disabled={pending}>{pending ? 'Căutăm…' : route.target === 'brand' ? 'Caută branduri în catalog' : 'Caută creatori în catalog'}</button>
    </form>
    {error && <p className="nb-alert" role="alert">{error}</p>}
    {examples && <p role="status">{examples.length ? 'Exemple cu surse: ' + examples.length : 'Nu avem exemple pentru aceste filtre. Încearcă alt domeniu sau revino la strategii.'}</p>}
    {examples?.map(partner => {
      const fact = partner.evidence[0]
      return <article className="nb-plan-example" key={partner.id || partner.name}>
        <h2>{partner.name}</h2>
        <p className="nb-small">{partner.category}</p>
        {fact.detail && <p>{fact.detail}</p>}
        <a className="nb-site" href={fact.url} target="_blank" rel="noopener noreferrer">{fact.title}<ArrowUpRight size={16} aria-hidden="true"/></a>
      </article>
    })}
  </>
}

export function StrategyPlanner({ brief, market, close }: { brief: Brief; market: LiveMarket; close: () => void }) {
  const [plan, setPlan] = useState(() => initialPlan(brief, market))
  const [view, setView] = useState<'prepare' | 'compare' | 'examples'>('prepare')
  const [selected, select] = useState(0)
  const [filters, setFilters] = useState<Record<string, string>>({})
  const heading = useRef<HTMLHeadingElement>(null)
  const { kpi, routes, sales } = compareStrategies(plan)
  const item = routes[selected] ?? routes[0]
  useLayoutEffect(() => {
    const el = heading.current
    if (el && !el.closest('[hidden]')) {
      el.focus({ preventScroll: true })
      el.parentElement?.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }, [view])

  return <section className="nb-result nb-plan">
    <button className="nb-button nb-back" type="button" onClick={view === 'prepare' ? close : () => setView(view === 'examples' ? 'compare' : 'prepare')}>
      <ArrowLeft size={18} aria-hidden="true"/>{view === 'prepare' ? 'Înapoi la căutare' : view === 'compare' ? 'Editează obiectivul' : 'Înapoi la comparație'}
    </button>
    <h1 tabIndex={-1} ref={heading} data-nb-focus>{view === 'prepare' ? 'Ce vrei să obții?' : view === 'compare' ? plan.goal : 'Exemple din catalog'}</h1>
    {view === 'prepare' && <PlannerForm plan={plan} setPlan={next => {
      if (plan.goal !== next.goal || plan.category !== next.category) setFilters({})
      setPlan(next)
      select(0)
    }} proceed={() => setView('compare')}/>}
    <div hidden={view !== 'compare'} className="nb-plan-compare">
      <p className="nb-small">{[plan.audience, plan.city, liveMarkets[plan.market], plan.horizon].filter(Boolean).join(' · ')}</p>
      <p className="nb-live-note"><strong>Comparăm:</strong> {kpi.toLocaleLowerCase('ro')}.</p>
      <RouteRail routes={routes} selected={selected} select={select} category={plan.category}/>
      <div className="nb-plan-details">
        <p className="nb-kicker">De confirmat · {item.title}</p>
        <dl>
          <div><dt>Oferi</dt><dd>{item.give}</dd></div>
          <div><dt>Primești</dt><dd>{item.get}</dd></div>
          <div><dt>Risc</dt><dd>{item.risk}</dd></div>
          <div><dt>Verifică</dt><dd>{item.proof}</dd></div>
        </dl>
        <p className="nb-small">{plan.resource === resources[5] ? 'Stabilește întâi ce poți oferi.' : 'Ai propus: ' + plan.resource + '.'}
          {plan.contribution && ' ' + plan.contribution} {plan.horizon === windows[0] ? 'Pentru 7 zile, cere o dată deja disponibilă.' : 'Confirmă livrarea în ' + plan.horizon + '.'}</p>
        {item.catalogue ? <button className="nb-button nb-primary" type="button" onClick={() => setView('examples')}>
          {item.target === 'brand' ? 'Vezi filtrele pentru branduri' : 'Vezi filtrele pentru creatori'} <ArrowRight size={17} aria-hidden="true"/>
        </button> : !item.constraint && <p className="nb-small">{item.target
          ? 'Catalogul acoperă doar România. Verifică surse din piața aleasă înainte de contact.'
          : 'Nu avem un catalog de evenimente. Cere organizatorului o confirmare scrisă înainte de rezervare.'}</p>}
      </div>
      <details className="nb-sources nb-plan-compact">
        <summary>Compară pe scurt <ChevronRight size={16} aria-hidden="true"/></summary>
        {routes.map(route => <div key={route.id}><h3>{route.title}</h3><p>{route.constraint || route.why}</p><p>Risc: {route.risk}</p></div>)}
      </details>
      {sales && <Thresholds key={plan.category + plan.market + plan.horizon + plan.resource + plan.onlineOnly} routes={routes} cap={plan.budgetEur}/>}
      <p className="nb-small">{plan.budgetEur ? 'Plafon: ' + plan.budgetEur + ' €.' : 'Buget necunoscut.'} Fără condiții confirmate, nu recomandăm o variantă câștigătoare.</p>
      <button className="nb-button" type="button" onClick={close}>Nu aleg acum</button>
    </div>
    {view === 'examples' && <Examples plan={plan} route={item} interest={filters[item.id] ?? item.interest ?? ''}
      edit={value => setFilters({ ...filters, [item.id]: value })}/>}
  </section>
}
