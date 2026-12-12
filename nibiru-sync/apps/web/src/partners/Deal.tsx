import { useId, useState } from 'react'
import { ArrowDownUp, ArrowLeft, ArrowRight, Banknote, ExternalLink, Handshake, Info, Target } from 'lucide-react'
import { calculateDeal, parseCustomers, parseEuroCents } from './economics'
import { bookingDraft, bookingPrice, bookingTerms, emptyBooking, usageTerms, type BookingPackage } from './booking'
import type { OfferDraft } from './Offer'
import { FinancePanel } from './finance/Finance'
import { useFinance, type Assumptions } from './finance/useFinance'
import { labels } from './finance/labels'
import { useLocale } from '../i18n/locale'
import type { Breakdown } from './finance/model'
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
// Keep draft-only information out of the public, versioned Connect offer.
export type DealOfferDraft = OfferDraft & { breakdown?: Breakdown; simulation?: Assumptions }

type DealProps = { readOnly?: boolean; brief: DealBrief; partner: DealPartner; onBack: () => void; onOffer: (draft: DealOfferDraft) => void }

function MoneyField({ label, hint, value, onChange }: { label: string; hint?: string; value: string; onChange: (value: string) => void }) {
  const { locale: lang } = useLocale()
  const id = useId()
  const invalid = Boolean(value.trim()) && parseEuroCents(value) === null
  return (
    <div className="nb-deal-field">
      <label htmlFor={id}>{label}</label>
      {hint && <div className="nb-deal-fieldhint" id={`${id}-hint`}>{hint}</div>}
      <div className="nb-deal-inputwrap">
        <input id={id} type="text" inputMode="decimal" maxLength={14} placeholder={labels[lang].unknown} value={value}
          aria-invalid={invalid} aria-describedby={[hint && `${id}-hint`, invalid && `${id}-error`].filter(Boolean).join(' ') || undefined} onChange={(event) => onChange(event.target.value)} />
        <span aria-hidden="true">EUR</span>
      </div>
      {invalid && <div id={`${id}-error`} className="nb-deal-error">{labels[lang].amountError}</div>}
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
  const finance = useFinance()
  const euro = finance.money
  const [cash, setCash] = useState('')
  const [organizerCost, setOrganizerCost] = useState('')
  const [organizerTarget, setOrganizerTarget] = useState('')
  const [organizerSavings, setOrganizerSavings] = useState('')
  const [activationCost, setActivationCost] = useState('')
  const [productCost, setProductCost] = useState('')
  const { margin, customers } = finance.inputs
  const [activation, setActivation] = useState(partner.activation.slice(0, 1000))
  const [deliverables, setDeliverables] = useState('')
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
          <p>Un precedent explică potrivirea, nu confirmă interesul pentru proiectul tău.</p>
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
        </fieldset>
      </div>
      </details>
      <div className="nb-deal-surface nb-deal-cash">
        <MoneyField label="Sumă propusă" hint={`Suma solicitată ${payerPossessive}, care merge către organizator. Lasă gol dacă rămâne de discutat.`} value={cash} onChange={setCash} />
      </div>
      <FinancePanel finance={finance} partnerName={partner.name} payer="partner" proposedCents={cashCents} sponsor={result} />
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
          simulation: { ...finance.inputs, activationCost, productCost },
        })}>Pregătește oferta <ArrowRight size={18} aria-hidden="true" /></button>}
      </section>
    </section>
  )
}

const bookingFormats = {
  artist: ['Concert', 'DJ set', 'Apariție la eveniment', 'Conținut pentru social media'],
  creator: ['Clip scurt', 'Serie de postări', 'Transmisiune live', 'Apariție la eveniment'],
}

function BookingDeal({ brief, partner, onBack, onOffer, readOnly }: DealProps) {
  const finance = useFinance()
  const euro = finance.money
  const [fees, setFees] = useState(emptyBooking)
  const [format, setFormat] = useState('')
  const [activation, setActivation] = useState(partner.activation.slice(0, 1000))
  const [deliverables, setDeliverables] = useState('')
  const { totalCents, overLimit, invalid, knownCents, ...breakdown } = bookingPrice(fees)
  const { expenses } = finance.inputs
  const knownCosts = (knownCents ?? 0) + (parseEuroCents(expenses) ?? 0)
  const terms = bookingTerms(fees, format, deliverables)
  const draft = bookingDraft(fees, brief.title, partner.name, activation, terms)
  const budget = parseEuroCents(String(brief.budgetEur ?? ''))
  const when = [brief.city, brief.eventDate].filter(Boolean).join(' · ')
  const creator = brief.targetKind === 'creator'
  const formats = creator ? bookingFormats.creator : bookingFormats.artist
  return <section className="nb-deal nb-booking" aria-label="Propunere de booking">
    <button className="nb-deal-back" type="button" onClick={onBack}><ArrowLeft size={17} aria-hidden="true" /> Înapoi la parteneri</button>
    <header className="nb-deal-intro">
      <p className="nb-deal-kicker"><Handshake size={16} aria-hidden="true" /> Propunere de booking</p>
      <h1>{partner.name}</h1>
      <p>{brief.title}{when ? ' · ' + when : ''}</p>
    </header>
    <div className="nb-booking-columns">
      <div className="nb-deal-surface nb-deal-offer">
        <h2>Ce vrei să primești?</h2>
        <label className="nb-deal-textfield">Formatul colaborării
          <select className="nb-input" value={format} onChange={event => setFormat(event.target.value)}>
            <option value="">Stabilim împreună</option>
            {formats.map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label className="nb-deal-textfield">{creator ? 'Ce propui creatorului' : 'Ce propui artistului'}
          <textarea rows={3} maxLength={1000} value={activation} onChange={event => setActivation(event.target.value)} />
        </label>
        <label className="nb-deal-textfield">Livrabile și condiții (opțional)
          <textarea rows={3} maxLength={1000} placeholder={creator ? 'Ex. 2 clipuri verticale și linkurile postărilor' : 'Ex. set de 45 min, probă de sunet și transport'} value={deliverables} onChange={event => setDeliverables(event.target.value)} />
        </label>
        <label className="nb-deal-textfield">Drepturi solicitate
          <select className="nb-input" value={fees.usage} onChange={event => setFees({ ...fees, usage: event.target.value as BookingPackage['usage'], rightsFee: '' })}>
            {Object.entries(usageTerms).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="nb-booking-exclusive"><input type="checkbox" checked={fees.exclusive} onChange={event => setFees({ ...fees, exclusive: event.target.checked, exclusiveFee: '' })} /> Solicit exclusivitate de categorie</label>
        <details className="nb-deal-details">
          <summary>Ce merită confirmat înainte de acord</summary>
          <ul><li>Data, locația, durata și formatul apariției.</li><li>Onorariul, transportul și condițiile de promovare sau filmare.</li><li>Titularul drepturilor, perioada, canalele și orice exclusivitate.</li></ul>
        </details>
        {terms.length > 1000 && <p className="nb-deal-error" role="alert">Scurtează livrabilele cu {terms.length - 1000} caractere pentru a include condițiile selectate.</p>}
      </div>
      <div className="nb-deal-surface nb-deal-offer">
        <h2>Cere un onorariu sau propune o sumă</h2>
        <p>Organizatorul plătește. Tarifele, drepturile și disponibilitatea rămân de confirmat.</p>
        <MoneyField label="Onorariu propus (opțional)" hint="Lasă gol pentru o cerere de preț. Scrie 0 doar când costul e zero." value={fees.base} onChange={base => setFees({ ...fees, base })} />
        {fees.usage !== 'none' && <MoneyField label="Supliment pentru drepturi" hint="Scrie 0 dacă este inclus în onorariu." value={fees.rightsFee} onChange={rightsFee => setFees({ ...fees, rightsFee })} />}
        {fees.exclusive && <MoneyField label="Supliment pentru exclusivitate" hint="Scrie 0 dacă este inclus în onorariu." value={fees.exclusiveFee} onChange={exclusiveFee => setFees({ ...fees, exclusiveFee })} />}
        <label className="nb-booking-exclusive">
          <input type="checkbox" checked={fees.otherFee !== undefined}
            onChange={event => setFees({ ...fees, otherFee: event.target.checked ? '' : undefined })} />
          {finance.t.addOther}
        </label>
        {fees.otherFee !== undefined && <MoneyField label={finance.t.other} hint={finance.t.otherHint}
          value={fees.otherFee} onChange={otherFee => setFees({ ...fees, otherFee })} />}
        <div className="nb-booking-quote" role="status" aria-atomic="true">
          <h3>Total propus partenerului</h3>
          {overLimit || invalid ? <p className="nb-deal-error">{overLimit ? 'Pachetul depășește limita de 10.000.000 €.' : 'Verifică sumele introduse.'}</p>
            : totalCents !== null ? <p className="nb-deal-amount">{euro(totalCents)}</p>
              : <p>{knownCents !== null && <>Subtotal cunoscut: <strong>{euro(knownCents)}</strong>. </>}Ceri o cotație pentru întregul pachet. Nu se trimite o sumă parțială.</p>}
          {budget !== null && <p>Buget intern: <strong>{euro(budget)}</strong>. Nu se trimite.{knownCosts > budget ? ' Costul depășește bugetul.' : ''}</p>}
        </div>
      </div>
    </div>
    <FinancePanel finance={finance} partnerName={partner.name} payer="organizer" proposedCents={totalCents} breakdown={breakdown} />
    {readOnly ? <p>Simulare locală. Nu poți crea sau distribui oferte în acest preview.</p> : <button className="nb-deal-next" type="button" disabled={!draft} onClick={() => draft && onOffer({ ...draft, breakdown, simulation: finance.inputs })}>Pregătește oferta <ArrowRight size={18} aria-hidden="true" /></button>}
  </section>
}

export default function Deal(props: DealProps) {
  return props.brief.targetKind === 'artist' || props.brief.targetKind === 'creator'
    ? <BookingDeal {...props} /> : <SponsorshipDeal {...props} />
}
