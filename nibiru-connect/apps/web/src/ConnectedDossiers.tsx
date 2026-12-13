import { BadgeCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { connectRequest, type ConnectedLanguage, type DealTerms } from './connect/memberDeals'
import { Campaigns } from './insights/CampaignDashboard'
import { readSources } from './insights/sources'
import { payerCosts, scenarioEconomics } from './partners/economics'

type Dossier = { id: string; threadId: string; acceptedVersion: number; acceptedAt: string; terms: DealTerms; status: 'agreed' }

function DossierDetails({ item, language, viewer }: { item: Dossier; language: ConnectedLanguage; viewer: string }) {
  const [open, setOpen] = useState<'finance' | 'insights' | null>(null)
  const [margin, setMargin] = useState('')
  const [customers, setCustomers] = useState('')
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  const euro = (n: number) => new Intl.NumberFormat(t('ro-RO','en-IE'), { style: 'currency', currency: 'EUR' }).format(n / 100)
  const date = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString(t('ro-RO','en-GB'), { timeZone: 'UTC' })
  const { deadline, service, deliverables, rights, exclusivity, feeCents } = item.terms
  const calculation = scenarioEconomics(payerCosts(feeCents, 0, 0), margin, customers)
  const data = readSources({ mode: 'live', organizationId: viewer,
    campaigns: [{ id: item.id, name: service, from: deadline, to: deadline, partners: [] }],
    obligations: [], finance: [],
  }, 'live')
  return <>
    <dl className="synq-dossier-terms">
      <div><dt>{t('Tarif agreat','Agreed fee')}</dt><dd>{euro(feeCents)}</dd></div>
      <div><dt>{t('Livrabile','Deliverables')}</dt><dd>{deliverables}</dd></div>
      <div><dt>{t('Termen','Deadline')}</dt><dd>{date(deadline)}</dd></div>
      <div><dt>{t('Drepturi de utilizare','Usage rights')}</dt><dd>{rights || '—'}</dd></div>
      <div><dt>{t('Exclusivitate','Exclusivity')}</dt><dd>{exclusivity || '—'}</dd></div>
    </dl>
    <div className="synq-dossier-actions">
      <button type="button" aria-expanded={open === 'finance'} onClick={() => setOpen(open === 'finance' ? null : 'finance')}>Finance</button>
      <button type="button" aria-expanded={open === 'insights'} onClick={() => setOpen(open === 'insights' ? null : 'insights')}>Insights</button>
    </div>
    {open === 'finance' && <section className="synq-dossier-finance" aria-label="Finance">
      <strong>{t('Tarif agreat', 'Agreed fee')} · {euro(feeCents)}</strong>
      <p>{t('Simulare doar pe tarif. Nu indică o plată sau venit măsurat.', 'Fee-only scenario. Not evidence of payment or measured revenue.')}</p>
      <label>{t('Marjă estimată per client (EUR)', 'Estimated margin per customer (EUR)')}<input inputMode="decimal" maxLength={14} value={margin} onChange={e => setMargin(e.target.value)} /></label>
      <label>{t('Clienți noi estimați','Estimated new customers')}<input inputMode="numeric" maxLength={10} value={customers} onChange={e => setCustomers(e.target.value)} /></label>
      <p>{t('Clienți la pragul de rentabilitate','Break-even customers')}: {calculation.breakEvenCustomers ?? '—'}</p>
      {calculation.netCents !== null && <p>{t('Rezultat net estimat','Estimated net contribution')}: {euro(calculation.netCents)}</p>}
    </section>}
    {open === 'insights' && <section className="synq-dossier-insights" aria-label="Insights">
      <p>{t('Nu există încă dovezi de livrare sau vânzări atribuite pentru acest dosar.', 'There is no delivery evidence or attributed revenue for this dossier yet.')}</p>
      <Campaigns data={data} lang={language} />
    </section>}
  </>
}

export function ConnectedDossiers({ language, onOpenThread }: { language: ConnectedLanguage; onOpenThread: (id: string) => void }) {
  const [result, setResult] = useState<{ viewer: string; dossiers: Dossier[] } | null>()
  const [revision, retry] = useState(0)
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  useEffect(() => {
    const controller = new AbortController()
    void connectRequest<{ viewer: string; dossiers: Dossier[] }>('dossiers', undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data) })
      .catch(() => { if (!controller.signal.aborted) setResult(null) })
    return () => controller.abort()
  }, [revision])
  if (result === undefined) return <p role="status">{t('Se încarcă dosarele…','Loading dossiers…')}</p>
  if (result === null) return <div role="alert">{t('Dosarele nu sunt disponibile.', 'Dossiers are unavailable.')} <button type="button" onClick={() => { setResult(undefined); retry(n => n + 1) }}>{t('Reîncearcă','Retry')}</button></div>
  if (!result.dossiers.length) return <section className="synq-dossier"><h2>{t('Niciun dosar încă', 'No dossiers yet')}</h2><p>{t('După ce ambele părți agreează o ofertă, versiunea finală apare aici.', 'Once both parties agree on an offer, the final revision appears here.')}</p></section>
  return <section className="synq-dossier-stack" aria-label={t('Dosare','Dossiers')}>
    {result.dossiers.map(item => <article className="synq-dossier" key={item.id}>
      <header><span><BadgeCheck size={17} aria-hidden />{t('Termeni agreați, nesemnați', 'Terms agreed, not signed')} · v{item.acceptedVersion}</span><h2>{item.terms.service}</h2></header>
      <DossierDetails item={item} language={language} viewer={result.viewer} />
      <button className="synq-dossier-thread" type="button" onClick={() => onOpenThread(item.threadId)}>{t('Vezi oferta și ciorna de contract în Connect','View offer and contract draft in Connect')}</button>
    </article>)}
  </section>
}
