import { useId, useState } from 'react'
import { ArrowDownUp, ArrowLeft, ArrowRight, Banknote, ExternalLink, Handshake, Info, Target } from 'lucide-react'
import { calculateDeal, parseCustomers, parseEuroCents } from './economics'
import './deal.css'

export type DealBrief = { title: string; category: string; city: string; audience: string; goal: string; contribution: string; targetKind?: 'brand' | 'artist' | 'creator'; eventDate?: string | null; budgetEur?: number | string | null }
export type DealPartner = {
  name: string
  category: string
  website: string
  rationale: string
  activation: string
  evidence: { title: string; url: string; detail: string }[]
}
export type DealOfferDraft = { title: string; partnerName: string; cashAmount: number | null; cashPayer?: 'organizer' | 'partner'; activation: string; deliverables: string }

type DealProps = { readOnly?: boolean; brief: DealBrief; partner: DealPartner; onBack: () => void; onOffer: (draft: DealOfferDraft) => void }

const currency = new Intl.NumberFormat('ro-RO', { style: 'currency', currency: 'EUR', minimumFractionDigits: 0, maximumFractionDigits: 2 })
const integer = new Intl.NumberFormat('ro-RO')
const euro = (value: number | null) => value === null ? 'Necunoscut' : currency.format(value / 100)
const clients = (value: number) => integer.format(value)

function MoneyField({ label, hint, value, onChange, kind = 'money' }: { label: string; hint?: string; value: string; onChange: (value: string) => void; kind?: 'money' | 'clients' }) {
  const id = useId()
  const invalid = Boolean(value.trim()) && (kind === 'money' ? parseEuroCents(value) : parseCustomers(value)) === null
  return (
    <div className="nb-deal-field">
      <label htmlFor={id}>{label}</label>
      {hint && <div className="nb-deal-fieldhint" id={`${id}-hint`}>{hint}</div>}
      <div className="nb-deal-inputwrap">
        <input id={id} type="text" inputMode={kind === 'money' ? 'decimal' : 'numeric'} maxLength={14} placeholder="Nesetat" value={value}
          aria-invalid={invalid} aria-describedby={[hint && `${id}-hint`, invalid && `${id}-error`].filter(Boolean).join(' ') || undefined} onChange={(event) => onChange(event.target.value)} />
        <span aria-hidden="true">{kind === 'money' ? 'EUR' : 'clienți'}</span>
      </div>
      {invalid && <div id={`${id}-error`} className="nb-deal-error">{kind === 'money' ? 'Introdu o sumă între 0 și 10.000.000 €, cu cel mult două zecimale.' : 'Introdu un număr întreg între 0 și 1.000.000.'}</div>}
    </div>
  )
}

function sourceUrl(source: string) {
  try {
    const url = new URL(source)
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null
  } catch { return null }
}

function SponsorshipDeal({ brief, partner, onBack, onOffer, readOnly }: DealProps) {
  const [cash, setCash] = useState('')
  const [organizerCost, setOrganizerCost] = useState('')
  const [organizerTarget, setOrganizerTarget] = useState('')
  const [organizerSavings, setOrganizerSavings] = useState('')
  const [activationCost, setActivationCost] = useState('')
  const [productCost, setProductCost] = useState('')
  const [margin, setMargin] = useState('')
  const [customers, setCustomers] = useState('')
  const [activation, setActivation] = useState(partner.activation.slice(0, 1000))
  const [deliverables, setDeliverables] = useState(brief.contribution.slice(0, 1000))
  const note = useId()
  const isTalent = brief.targetKind === 'artist' || brief.targetKind === 'creator'
  const payer = isTalent ? 'partener' : 'sponsor'
  const payerLabel = isTalent ? 'Partener' : 'Sponsor'
  const payerWithArticle = isTalent ? 'partenerul' : 'sponsorul'
  const definitePayer = isTalent ? 'Partenerul' : 'Sponsorul'
  const payerPossessive = isTalent ? 'partenerului' : 'sponsorului'
  const cashCents = parseEuroCents(cash)
  const result = calculateDeal({
    cashCents, organizerCostCents: parseEuroCents(organizerCost), organizerTargetCents: parseEuroCents(organizerTarget),
    organizerSavingsCents: parseEuroCents(organizerSavings), sponsorActivationCents: parseEuroCents(activationCost), sponsorProductCostCents: parseEuroCents(productCost),
    marginCents: parseEuroCents(margin), payingCustomers: parseCustomers(customers),
  })
  const checks: [string, number | null][] = [
    ['Minim pentru organizator', result.organizerMinCents], ['Rezultat net pentru organizator la oferta propusă', result.organizerNetCents],
    [`Cost total pentru ${payer} la oferta propusă`, result.sponsorTotalCents], [`Rezultat net pentru ${payer} în acest scenariu`, result.sponsorNetCents],
  ]
  const validOffer = Boolean((!cash.trim() || cashCents !== null) && activation.trim() && deliverables.trim())

  return (
    <section className="nb-deal" aria-label="Analiza parteneriatului">
      <button className="nb-deal-back" type="button" onClick={onBack}><ArrowLeft size={17} aria-hidden="true" /> Înapoi la parteneri</button>
      <header className="nb-deal-intro">
        <p className="nb-deal-kicker"><Handshake size={16} aria-hidden="true" /> Analiză de parteneriat</p>
        <h1>{partner.name}</h1>
        <p>{brief.title} · {brief.city}</p>
      </header>
      <div className="nb-deal-surface nb-deal-about">
        <div><h2>De ce s-ar potrivi</h2><p>{partner.rationale}</p></div>
        {partner.evidence.length > 0 && <details className="nb-deal-details">
          <summary>Exemple și surse ({partner.evidence.length})</summary>
          <ul>{partner.evidence.map((entry, index) => {
            const url = sourceUrl(entry.url)
            return <li key={`${entry.url}-${index}`}>
              {url ? <a href={url} target="_blank" rel="noopener noreferrer">{entry.title} <ExternalLink size={14} aria-hidden="true" /></a> : <strong>{entry.title}</strong>}
              <p>{entry.detail}</p>
            </li>
          })}</ul>
          <p>Un precedent explică potrivirea, nu confirmă interesul pentru evenimentul tău.</p>
        </details>}
      </div>
      <div className="nb-deal-econ-head">
        <h2>Cât ar trebui să valoreze acordul?</h2>
        {isTalent && <p><Info size={16} aria-hidden="true" /> Acest calculator se aplică numai dacă partenerul cofinanțează activarea. Nu estimează onorariul sau disponibilitatea pentru o rezervare. Pentru o colaborare plătită de organizator, lasă suma de mai jos goală și discută onorariul separat.</p>}
        <p><Info size={16} aria-hidden="true" /> Completează ipotezele pe care le ai. Lasă necunoscutele goale; scrie 0 doar când valoarea chiar e zero.</p>
      </div>
      <details className="nb-deal-surface nb-deal-details nb-deal-assumptions">
        <summary>Costuri și ipoteze opționale</summary>
      <div className="nb-deal-grid">
        <fieldset className="nb-deal-surface nb-deal-inputs">
          <legend><Banknote size={16} aria-hidden="true" /> Organizator</legend>
          <MoneyField label="Cost de livrare" hint="Costul în plus pentru a livra această activare." value={organizerCost} onChange={setOrganizerCost} />
          <MoneyField label="Câștig minim dorit" hint="Ce vrei să rămână după costul de livrare." value={organizerTarget} onChange={setOrganizerTarget} />
          <MoneyField label="Economii documentate" hint="Costuri evitate datorită produselor primite, nu prețul lor de raft." value={organizerSavings} onChange={setOrganizerSavings} />
        </fieldset>
        <fieldset className="nb-deal-surface nb-deal-inputs">
          <legend><Target size={16} aria-hidden="true" /> {payerLabel}</legend>
          <MoneyField label="Cost de activare" hint={`Personal, stand, transport sau promovare, separat de contribuția financiară a ${payerPossessive} și de produse.`} value={activationCost} onChange={setActivationCost} />
          <MoneyField label="Costul real al produselor oferite" value={productCost} onChange={setProductCost} />
          <MoneyField label="Marjă per client nou" hint="Suma care rămâne după costurile variabile ale vânzării, nu valoarea comenzii." value={margin} onChange={setMargin} />
          <MoneyField label="Clienți noi plătitori" hint="Ipoteza ta, nu o prognoză a aplicației." value={customers} onChange={setCustomers} kind="clients" />
        </fieldset>
      </div>
      </details>
      <div className="nb-deal-surface nb-deal-cash">
        <MoneyField label="Sumă propusă" hint={`Suma solicitată ${payerPossessive}, care merge către organizator. Lasă gol dacă rămâne de discutat.`} value={cash} onChange={setCash} />
      </div>
      <section className="nb-deal-surface nb-deal-range" aria-labelledby={note}>
        <p className="nb-deal-kicker"><ArrowDownUp size={16} aria-hidden="true" /> Rezultatul scenariului</p>
        <div aria-live="polite" aria-atomic="true">
          <h2 id={note}>Zona de acord</h2>
          {result.range === 'unknown' && <p>Nu avem încă o zonă de acord. Completează costurile și câștigul dorit ale organizatorului, plus costurile, marja și clienții noi estimați ai {payerPossessive}.</p>}
          {result.range === 'agreement' && <><p className="nb-deal-amount">{euro(result.organizerMinCents)} – {euro(result.sponsorMaxCents)}</p><p>În acest interval, organizatorul își atinge câștigul dorit, iar {payerWithArticle} își acoperă costurile din vânzările estimate.</p></>}
          {result.range === 'gap' && <><p className="nb-deal-amount">Lipsesc {euro(result.gapCents)}</p><p>{result.sponsorMaxCents !== null && result.sponsorMaxCents < 0 ? `${definitePayer} nu își acoperă costurile nici fără taxă. ` : `${definitePayer} poate plăti cel mult ${euro(result.sponsorMaxCents)} în acest scenariu. `}Schimbă pachetul: redu costul de livrare sau de activare, ori înlocuiește o parte din bani cu produse care reduc un cost real. Verifică din nou cifrele.</p></>}
          {result.proposedFits !== null && <p className="nb-deal-fit"><strong>{result.proposedFits ? 'Oferta propusă se încadrează.' : 'Oferta propusă nu se încadrează.'}</strong></p>}
        </div>
        <dl className="nb-deal-metrics">{checks.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{euro(amount)}</dd></div>)}</dl>
        <div className="nb-deal-threshold">
          <h3>Câți clienți noi acoperă costul?</h3>
          <p>{result.breakEvenImpossible ? 'Niciun număr de clienți nu acoperă un cost pozitiv dacă marja este zero.'
            : result.breakEvenCustomers !== null ? <><strong>{clients(result.breakEvenCustomers)}</strong> {result.breakEvenCustomers === 1 ? 'client nou plătitor' : 'clienți noi plătitori'}</>
              : `Introdu suma propusă, costurile ${payerPossessive} și marja. Nu ai nevoie de o estimare de clienți pentru acest calcul.`}</p>
        </div>
        <details className="nb-deal-details">
          <summary>Cum se calculează?</summary>
          <ul>
            <li>Minimul organizatorului = cost de livrare + câștig dorit − economii, dar nu mai puțin de 0 €.</li>
            <li>Maximul {payerPossessive} = clienți noi × marjă − cost de activare − cost produse. O valoare sub zero înseamnă că nici o taxă de 0 € nu acoperă costurile în scenariul introdus.</li>
            <li>Pragul de rentabilitate = cost total ÷ marjă, rotunjit în sus la un client întreg.</li>
          </ul>
        </details>
      </section>
      <section className="nb-deal-surface nb-deal-offer">
        <h2>Ce primește partenerul</h2>
        <p>Oferta include contribuția solicitată {payerPossessive}, activarea și ce oferi. Calculele, marja și bugetele interne nu se trimit.</p>
        <label className="nb-deal-textfield">Activarea propusă<textarea rows={3} maxLength={1000} value={activation} onChange={(event) => setActivation(event.target.value)} /></label>
        <label className="nb-deal-textfield">Ce oferă organizatorul<textarea rows={3} maxLength={1000} value={deliverables} onChange={(event) => setDeliverables(event.target.value)} /></label>
        {readOnly ? <p>Simulare locală. Nu poți crea sau distribui oferte în acest preview.</p> : <button type="button" className="nb-deal-next" disabled={!validOffer} onClick={() => onOffer({
          title: brief.title.trim().slice(0, 120), partnerName: partner.name.trim().slice(0, 120), cashAmount: cashCents === null ? null : cashCents / 100,
          activation: activation.trim(), deliverables: deliverables.trim(),
        })}>Pregătește oferta <ArrowRight size={18} aria-hidden="true" /></button>}
      </section>
    </section>
  )
}

function BookingDeal({ brief, partner, onBack, onOffer, readOnly }: DealProps) {
  const [cash, setCash] = useState('')
  const [activation, setActivation] = useState(partner.activation.slice(0, 1000))
  const [deliverables, setDeliverables] = useState(brief.contribution.slice(0, 1000))
  const proposed = parseEuroCents(cash)
  const budget = parseEuroCents(String(brief.budgetEur ?? ''))
  const valid = (!cash.trim() || proposed !== null) && Boolean(activation.trim())
  const when = [brief.city, brief.eventDate].filter(Boolean).join(' · ')
  return <section className="nb-deal" aria-label="Propunere de booking">
    <button className="nb-deal-back" type="button" onClick={onBack}><ArrowLeft size={17} aria-hidden="true" /> Înapoi la parteneri</button>
    <header className="nb-deal-intro">
      <p className="nb-deal-kicker"><Handshake size={16} aria-hidden="true" /> Propunere de booking</p>
      <h1>{partner.name}</h1>
      <p>{brief.title}{when ? ' · ' + when : ''}</p>
    </header>
    <section className="nb-deal-surface nb-deal-offer">
      <h2>Cere un onorariu sau propune o sumă</h2>
      <p>Organizatorul plătește artistul sau creatorul. Disponibilitatea și tariful nu sunt confirmate.</p>
      <MoneyField label="Onorariu propus (opțional)" hint="Lasă gol ca să ceri o ofertă, nu ca să propui 0 €." value={cash} onChange={setCash} />
      {budget !== null && <p>Bugetul tău intern: <strong>{euro(budget)}</strong>. Nu se trimite.{proposed !== null && proposed > budget ? ' Suma propusă depășește bugetul.' : ''}</p>}
      <label className="nb-deal-textfield">Ce propui artistului<textarea rows={3} maxLength={1000} value={activation} onChange={event => setActivation(event.target.value)} /></label>
      <label className="nb-deal-textfield">Ce include evenimentul (opțional)<textarea rows={2} maxLength={1000} placeholder="Ex. scenă, sonorizare, transport" value={deliverables} onChange={event => setDeliverables(event.target.value)} /></label>
      <details className="nb-deal-details">
        <summary>Ce merită confirmat înainte de acord</summary>
        <ul><li>Data, locația, durata și formatul apariției.</li><li>Onorariul, transportul și condițiile de promovare sau filmare.</li></ul>
      </details>
      {readOnly ? <p>Simulare locală. Nu poți crea sau distribui oferte în acest preview.</p> : <button className="nb-deal-next" type="button" disabled={!valid} onClick={() => onOffer({
        title: brief.title.trim().slice(0,120), partnerName: partner.name.trim().slice(0,120),
        cashAmount: proposed === null ? null : proposed / 100, cashPayer: 'organizer',
        activation: activation.trim(), deliverables: deliverables.trim() || 'Detalii de stabilit împreună.',
      })}>Pregătește oferta <ArrowRight size={18} aria-hidden="true" /></button>}
    </section>
  </section>
}

export default function Deal(props: DealProps) {
  return props.brief.targetKind === 'artist' || props.brief.targetKind === 'creator'
    ? <BookingDeal {...props} /> : <SponsorshipDeal {...props} />
}
