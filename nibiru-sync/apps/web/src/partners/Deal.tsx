import { InternalBookingInfo } from './InternalConnect'
import { useId, useState } from 'react'
import { ArrowDownUp, ArrowLeft, ArrowRight, Banknote, ExternalLink, Handshake, Info, Target } from 'lucide-react'
import { calculateDeal, parseCustomers, parseEuroCents } from './economics'
import { bookingDraft, bookingPrice, bookingTerms, emptyBooking, usageOptions, type BookingPackage } from './booking'
import type { OfferDraft } from './Offer'
import { FinancePanel } from './finance/Finance'
import { useFinance, type Assumptions } from './finance/useFinance'
import { labels } from './finance/labels'
import { useLocale } from '../i18n/locale'
import type { Breakdown } from './finance/model'
import './deal.css'

export type DealBrief = { title: string; category: string; city: string; audience: string; goal: string; contribution: string; targetKind?: 'brand' | 'artist' | 'creator'; eventDate?: string | null; budgetEur?: number | string | null }
export type DealPartner = {
  id?: string
  catalogKey?: string
  live?: true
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
  const { t } = useLocale()
  const [cash, setCash] = useState('')
  const [organizerCost, setOrganizerCost] = useState('')
  const [organizerTarget, setOrganizerTarget] = useState('')
  const [organizerSavings, setOrganizerSavings] = useState('')
  const [activationCost, setActivationCost] = useState('')
  const [productCost, setProductCost] = useState('')
  const { margin, customers } = finance.inputs
  const [editedActivation, setActivation] = useState<string>()
  const activation = editedActivation ?? partner.activation.slice(0, 1000)
  const [deliverables, setDeliverables] = useState('')
  const note = useId()
  const cashCents = parseEuroCents(cash)
  const result = calculateDeal({
    cashCents, organizerCostCents: parseEuroCents(organizerCost), organizerTargetCents: parseEuroCents(organizerTarget),
    organizerSavingsCents: parseEuroCents(organizerSavings), sponsorActivationCents: parseEuroCents(activationCost), sponsorProductCostCents: parseEuroCents(productCost),
    marginCents: parseEuroCents(margin), payingCustomers: parseCustomers(customers),
  })
  const checks: [string, number | null][] = [
    [t('Minim pentru organizator', 'Organizer minimum'), result.organizerMinCents], [t('Rezultat net pentru organizator la oferta propusă', 'Organizer net at the proposed price'), result.organizerNetCents],
    [t('Cost total pentru sponsor la oferta propusă', 'Total sponsor cost at the proposed price'), result.sponsorTotalCents], [t('Rezultat net pentru sponsor în acest scenariu', 'Sponsor net in this scenario'), result.sponsorNetCents],
  ]
  const validOffer = Boolean((!cash.trim() || cashCents !== null) && activation.trim() && deliverables.trim())

  return (
    <section className="nb-deal" aria-label={t('Analiza parteneriatului', 'Partnership analysis')}>
      <button className="nb-deal-back" type="button" onClick={onBack}><ArrowLeft size={17} aria-hidden="true" /> {t('Înapoi la parteneri', 'Back to partners')}</button>
      <header className="nb-deal-intro">
        <p className="nb-deal-kicker"><Handshake size={16} aria-hidden="true" /> {t('Analiză de parteneriat', 'Partnership analysis')}</p>
        <h1>{partner.name}</h1>
        <p>{[brief.title, brief.city].filter(Boolean).join(' · ')}</p>
      </header>
      <div className="nb-deal-surface nb-deal-about">
        <div><h2>{t('De ce s-ar potrivi', 'Why it could work')}</h2><p>{partner.rationale}</p></div>
        {partner.evidence.length > 0 && <details className="nb-deal-details">
          <summary>{t('Exemple și surse', 'Examples and sources')} ({partner.evidence.length})</summary>
          <ul>{partner.evidence.map((entry, index) => {
            const url = sourceUrl(entry.url)
            return <li key={`${entry.url}-${index}`}>
              {url ? <a href={url} target="_blank" rel="noopener noreferrer">{entry.title} <ExternalLink size={14} aria-hidden="true" /></a> : <strong>{entry.title}</strong>}
              <p>{entry.detail}</p>
            </li>
          })}</ul>
          <p>{t('Un precedent explică potrivirea, nu confirmă interesul pentru proiectul tău.', 'Past work may explain the fit. It does not confirm interest in your project.')}</p>
        </details>}
      </div>
      <div className="nb-deal-econ-head">
        <h2>{t('Cât ar trebui să valoreze acordul?', 'What should the deal be worth?')}</h2>
        <p><Info size={16} aria-hidden="true" />{t('Completează ipotezele pe care le ai. Lasă necunoscutele goale; scrie 0 doar când valoarea chiar e zero.', 'Enter what you know. Leave unknown amounts blank and use 0 only for a true zero.')}</p>
      </div>
      <details className="nb-deal-surface nb-deal-details nb-deal-assumptions">
        <summary>{t('Costuri și ipoteze opționale', 'Costs and optional assumptions')}</summary>
      <div className="nb-deal-grid">
        <fieldset className="nb-deal-surface nb-deal-inputs">
          <legend><Banknote size={16} aria-hidden="true" /> {t('Organizator', 'Organizer')}</legend>
          <MoneyField label={t('Cost de livrare', 'Delivery cost')} hint={t('Costul în plus pentru a livra această activare.', 'Extra cost of delivering this activation.')} value={organizerCost} onChange={setOrganizerCost} />
          <MoneyField label={t('Câștig minim dorit', 'Minimum target profit')} hint={t('Ce vrei să rămână după costul de livrare.', 'What you want to keep after delivery costs.')} value={organizerTarget} onChange={setOrganizerTarget} />
          <MoneyField label={t('Economii documentate', 'Documented savings')} hint={t('Costuri evitate datorită produselor primite, nu prețul lor de raft.', 'Costs avoided by receiving products, not their retail price.')} value={organizerSavings} onChange={setOrganizerSavings} />
        </fieldset>
        <fieldset className="nb-deal-surface nb-deal-inputs">
          <legend><Target size={16} aria-hidden="true" /> Sponsor</legend>
          <MoneyField label={t('Cost de activare', 'Activation cost')} hint={t('Personal, stand, transport sau promovare, separat de contribuția financiară a sponsorului și de produse.', 'Staff, booth, travel or promotion, separate from the sponsor’s cash and products.')} value={activationCost} onChange={setActivationCost} />
          <MoneyField label={t('Costul real al produselor oferite', 'Actual cost of products supplied')} value={productCost} onChange={setProductCost} />
        </fieldset>
      </div>
      </details>
      <div className="nb-deal-surface nb-deal-cash">
        <MoneyField label={t('Sumă propusă', 'Proposed amount')} hint={t('Suma solicitată sponsorului, care merge către organizator. Lasă gol dacă rămâne de discutat.', 'Amount requested from the sponsor for the organizer. Leave blank if negotiable.')} value={cash} onChange={setCash} />
      </div>
      <FinancePanel finance={finance} partnerName={partner.name} payer="partner" proposedCents={cashCents} sponsor={result} />
      <section className="nb-deal-surface nb-deal-range" aria-labelledby={note}>
        <p className="nb-deal-kicker"><ArrowDownUp size={16} aria-hidden="true" /> {t('Rezultatul scenariului', 'Scenario results')}</p>
        <div aria-live="polite" aria-atomic="true">
          <h2 id={note}>{t('Zona de acord', 'Agreement range')}</h2>
          {result.range === 'unknown' && <p>{t('Nu avem încă o zonă de acord. Completează costurile și câștigul dorit ale organizatorului, plus costurile, marja și clienții noi estimați ai sponsorului.', 'To see the range, add organizer costs and target profit plus the sponsor’s costs, margin and expected new customers.')}</p>}
          {result.range === 'agreement' && <><p className="nb-deal-amount">{euro(result.organizerMinCents)} – {euro(result.sponsorMaxCents)}</p><p>{t('În acest interval, organizatorul își atinge câștigul dorit, iar sponsorul își acoperă costurile din vânzările estimate.', 'Within this range the organizer meets the profit target and the sponsor covers costs from projected sales.')}</p></>}
          {result.range === 'gap' && <>
            <p className="nb-deal-amount">{t('Lipsesc', 'Shortfall:')} {euro(result.gapCents)}</p>
            <p>{result.sponsorMaxCents !== null && result.sponsorMaxCents < 0
              ? t('Sponsorul nu își acoperă costurile nici fără taxă.', 'The sponsor cannot cover costs even with no fee.')
              : t(`Sponsorul poate plăti cel mult ${euro(result.sponsorMaxCents)} în acest scenariu.`, `The sponsor can pay up to ${euro(result.sponsorMaxCents)} in this scenario.`)}
              {' '}{t('Schimbă pachetul: redu costul de livrare sau de activare, ori înlocuiește o parte din bani cu produse care reduc un cost real. Verifică din nou cifrele.', 'Try reducing delivery or activation costs, or replace some cash with products that offset real costs. Then check the figures again.')}
            </p>
          </>}
          {result.proposedFits !== null && <p className="nb-deal-fit"><strong>{result.proposedFits ? t('Oferta propusă se încadrează.', 'The proposal is within the range.') : t('Oferta propusă nu se încadrează.', 'The proposal is outside the range.')}</strong></p>}
        </div>
        <dl className="nb-deal-metrics">{checks.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{euro(amount)}</dd></div>)}</dl>
        <details className="nb-deal-details">
          <summary>{t('Cum se calculează?', 'How is this calculated?')}</summary>
          <ul>
            <li>{t('Minimul organizatorului = cost de livrare + câștig dorit − economii, dar nu mai puțin de 0 €.', 'Organizer minimum = delivery cost + target profit − savings, with a floor of €0.')}</li>
            <li>{t('Maximul sponsorului = clienți noi × marjă − cost de activare − cost produse. O valoare sub zero înseamnă că nici o taxă de 0 € nu acoperă costurile în scenariul introdus.', 'Sponsor maximum = new customers × margin − activation cost − product cost. A negative amount means that even a €0 fee would not cover costs.')}</li>
            <li>{t('Pragul de rentabilitate = cost total ÷ marjă, rotunjit în sus la un client întreg.', 'Break-even point = total cost ÷ margin, rounded up to a whole customer.')}</li>
          </ul>
        </details>
      </section>
      <section className="nb-deal-surface nb-deal-offer">
        <h2>{t('Ce primește partenerul', 'What the partner receives')}</h2>
        <p>{t('Oferta include contribuția solicitată sponsorului, activarea și ce oferi. Calculele, marja și bugetele interne nu se trimit.', 'The offer includes the requested contribution, activation and deliverables. Your calculations, margin and budgets stay private.')}</p>
        <label className="nb-deal-textfield">{t('Activarea propusă', 'Proposed activation')}<textarea rows={3} maxLength={1000} value={activation} onChange={(event) => setActivation(event.target.value)} /></label>
        <label className="nb-deal-textfield">{t('Ce oferă organizatorul', 'Organizer deliverables')}<textarea rows={3} maxLength={1000} value={deliverables} onChange={(event) => setDeliverables(event.target.value)} /></label>
        {readOnly ? <p>{t('Simulare locală. Nu poți crea sau distribui oferte în acest preview.', 'Local simulation. You cannot create or share offers in this preview.')}</p> : <button type="button" className="nb-deal-next" disabled={!validOffer} onClick={() => onOffer({
          title: brief.title.trim().slice(0, 120), partnerName: partner.name.trim().slice(0, 120), cashAmount: cashCents === null ? null : cashCents / 100,
          activation: activation.trim(), deliverables: deliverables.trim(),
          simulation: { ...finance.inputs, activationCost, productCost },
        })}>{t('Pregătește oferta', 'Prepare an offer')} <ArrowRight size={18} aria-hidden="true" /></button>}
      </section>
    </section>
  )
}

const bookingFormats = {
  artist: [['Concert', 'Concert'], ['DJ set', 'DJ set'], ['Apariție la eveniment', 'Event appearance'], ['Conținut pentru social media', 'Social media content']],
  creator: [['Clip scurt', 'Short video'], ['Serie de postări', 'Series of posts'], ['Transmisiune live', 'Live stream'], ['Apariție la eveniment', 'Event appearance']],
} as const

function BookingDeal({ brief, partner, onBack, onOffer, readOnly }: DealProps) {
  const finance = useFinance()
  const euro = finance.money
  const { t, locale } = useLocale()
  const [fees, setFees] = useState(emptyBooking)
  const [format, setFormat] = useState('')
  const [editedActivation, setActivation] = useState<string>()
  const activation = editedActivation ?? partner.activation.slice(0, 1000)
  const [deliverables, setDeliverables] = useState('')
  const { totalCents, overLimit, invalid, knownCents, ...breakdown } = bookingPrice(fees)
  const { expenses } = finance.inputs
  const knownCosts = (knownCents ?? 0) + (parseEuroCents(expenses) ?? 0)
  const budget = parseEuroCents(String(brief.budgetEur ?? ''))
  const project = [brief.title, brief.city, brief.eventDate].filter(Boolean).join(' · ')
  const creator = brief.targetKind === 'creator'
  const formats = creator ? bookingFormats.creator : bookingFormats.artist
  const selected = formats.find(([value]) => value === format)
  const terms = bookingTerms(fees, selected ? t(selected[0], selected[1]) : '', deliverables, locale)
  const draft = bookingDraft(fees, brief.title, partner.name, activation, terms)
  return <section className="nb-deal nb-booking" aria-label={t('Propunere de booking', 'Booking proposal')}>
    <button className="nb-deal-back" type="button" onClick={onBack}><ArrowLeft size={17} aria-hidden="true" /> {t('Înapoi la parteneri', 'Back to partners')}</button>
    <header className="nb-deal-intro">
      <p className="nb-deal-kicker"><Handshake size={16} aria-hidden="true" /> {t('Propunere de booking', 'Booking proposal')}</p>
      <h1>{partner.name}</h1>
      {project && <p>{project}</p>}
    </header>
    <div className="nb-booking-columns">
      <div className="nb-deal-surface nb-deal-offer">
        <h2>{t('Ce vrei să primești?', 'What would you like to book?')}</h2>
        <label className="nb-deal-textfield">{t('Formatul colaborării', 'Collaboration format')}
          <select className="nb-input" value={format} onChange={event => setFormat(event.target.value)}>
            <option value="">{t('Stabilim împreună', 'Decide together')}</option>
            {formats.map(([ro, en]) => <option key={ro} value={ro}>{t(ro, en)}</option>)}
          </select>
        </label>
        <label className="nb-deal-textfield">{creator ? t('Ce propui creatorului', 'Your proposal for the creator') : t('Ce propui artistului', 'Your proposal for the artist')}
          <textarea rows={3} maxLength={1000} value={activation} onChange={event => setActivation(event.target.value)} />
        </label>
        <label className="nb-deal-textfield">{t('Livrabile și condiții (opțional)', 'Deliverables and terms (optional)')}
          <textarea rows={3} maxLength={1000} placeholder={creator ? t('Ex. 2 clipuri verticale și linkurile postărilor', 'e.g. 2 vertical videos and links to the posts') : t('Ex. set de 45 min, probă de sunet și transport', 'e.g. a 45-minute set, soundcheck and travel')} value={deliverables} onChange={event => setDeliverables(event.target.value)} />
        </label>
        <label className="nb-deal-textfield">{t('Drepturi solicitate', 'Requested rights')}
          <select className="nb-input" value={fees.usage} onChange={event => setFees({ ...fees, usage: event.target.value as BookingPackage['usage'], rightsFee: '' })}>
            {Object.entries(usageOptions(locale)).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <label className="nb-booking-exclusive"><input type="checkbox" checked={fees.exclusive} onChange={event => setFees({ ...fees, exclusive: event.target.checked, exclusiveFee: '' })} /> {t('Solicit exclusivitate de categorie', 'Request category exclusivity')}</label>
        <details className="nb-deal-details">
          <summary>{t('Ce merită confirmat înainte de acord', 'What to confirm before agreement')}</summary>
          <ul><li>{t('Data, locația, durata și formatul apariției.', 'Date, location, duration and format of the appearance.')}</li><li>{t('Onorariul, transportul și condițiile de promovare sau filmare.', 'Fee, travel, promotion and filming terms.')}</li><li>{t('Titularul drepturilor, perioada, canalele și orice exclusivitate.', 'Rights holder, term, channels and any exclusivity.')}</li></ul>
        </details>
        {terms.length > 1000 && <p className="nb-deal-error" role="alert">{t(`Scurtează livrabilele cu ${terms.length - 1000} caractere pentru a include condițiile selectate.`, `Shorten deliverables by ${terms.length - 1000} characters to include the selected terms.`)}</p>}
      </div>
      <div className="nb-deal-surface nb-deal-offer">
        <h2>{t('Cere un onorariu sau propune o sumă', 'Request a quote or propose a fee')}</h2>
        <p>{t('Organizatorul plătește. Tarifele, drepturile și disponibilitatea rămân de confirmat.', 'The organizer pays. Fees, rights and availability still need confirmation.')}</p>
        {!readOnly && <InternalBookingInfo partner={partner} eventDate={brief.eventDate ?? undefined} apply={base => setFees({ ...fees, base })} />}
        <MoneyField label={t('Onorariu propus (opțional)', 'Proposed fee (optional)')} hint={t('Lasă gol pentru o cerere de preț. Scrie 0 doar când costul e zero.', 'Leave blank to request a quote. Enter 0 only if there is no fee.')} value={fees.base} onChange={base => setFees({ ...fees, base })} />
        {fees.usage !== 'none' && <MoneyField label={t('Supliment pentru drepturi', 'Additional rights fee')} hint={t('Scrie 0 dacă este inclus în onorariu.', 'Enter 0 if included in the fee.')} value={fees.rightsFee} onChange={rightsFee => setFees({ ...fees, rightsFee })} />}
        {fees.exclusive && <MoneyField label={t('Supliment pentru exclusivitate', 'Exclusivity fee')} hint={t('Scrie 0 dacă este inclus în onorariu.', 'Enter 0 if included in the fee.')} value={fees.exclusiveFee} onChange={exclusiveFee => setFees({ ...fees, exclusiveFee })} />}
        <label className="nb-booking-exclusive">
          <input type="checkbox" checked={fees.otherFee !== undefined}
            onChange={event => setFees({ ...fees, otherFee: event.target.checked ? '' : undefined })} />
          {finance.t.addOther}
        </label>
        {fees.otherFee !== undefined && <MoneyField label={finance.t.other} hint={finance.t.otherHint}
          value={fees.otherFee} onChange={otherFee => setFees({ ...fees, otherFee })} />}
        <div className="nb-booking-quote" role="status" aria-atomic="true">
          <h3>{t('Total propus partenerului', 'Total proposed to the partner')}</h3>
          {overLimit || invalid ? <p className="nb-deal-error">{overLimit ? t('Pachetul depășește limita de 10.000.000 €.', 'This package exceeds the €10,000,000 limit.') : t('Verifică sumele introduse.', 'Check the amounts you entered.')}</p>
            : totalCents !== null ? <p className="nb-deal-amount">{euro(totalCents)}</p>
              : <p>{knownCents !== null && <>{t('Subtotal cunoscut:', 'Known subtotal:')} <strong>{euro(knownCents)}</strong>. </>}{t('Ceri o cotație pentru întregul pachet. Nu se trimite o sumă parțială.', 'You are requesting a quote for the entire package. No partial amount will be shared.')}</p>}
          {budget !== null && <p>{t('Buget intern:', 'Internal budget:')} <strong>{euro(budget)}</strong>. {t('Nu se trimite.', 'Not shared.')}{knownCosts > budget ? t(' Costul depășește bugetul.', ' The cost exceeds the budget.') : ''}</p>}
        </div>
      </div>
    </div>
    <FinancePanel finance={finance} partnerName={partner.name} payer="organizer" proposedCents={totalCents} breakdown={breakdown} />
    {readOnly ? <p>{t('Simulare locală. Nu poți crea sau distribui oferte în acest preview.', 'Local simulation. You cannot create or share offers in this preview.')}</p> : <button className="nb-deal-next" type="button" disabled={!draft} onClick={() => draft && onOffer({ ...draft, breakdown, simulation: finance.inputs })}>{t('Pregătește oferta', 'Prepare an offer')} <ArrowRight size={18} aria-hidden="true" /></button>}
  </section>
}

export default function Deal(props: DealProps) {
  return props.brief.targetKind === 'artist' || props.brief.targetKind === 'creator'
    ? <BookingDeal {...props} /> : <SponsorshipDeal {...props} />
}
