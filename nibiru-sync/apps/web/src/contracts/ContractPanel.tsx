import { useLocale } from '../i18n/locale'
import { useEffect, useState } from 'react'
import { ContractEditor } from './ContractEditor'
import { ContractError, contractRequest, errorMessage, statusLabels, type Contract, type ContractData } from './model'
import './contracts.css'

function formatters(tag: string) {
  const date = new Intl.DateTimeFormat(tag, { dateStyle: 'medium' })
  return {
    quantityFormat: new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }),
    currency: new Intl.NumberFormat(tag, { style: 'currency', currency: 'EUR' }),
    // A date-only deadline is a calendar day, not a UTC timestamp.
    dateLabel: (value: string) => date.format(new Date(value.length === 10 ? value + 'T12:00:00' : value)),
  }
}

const formats = { ro: formatters('ro-RO'), en: formatters('en-GB') }

function ContractRecord({ contract }: { contract: Contract }) {
  const { t, locale } = useLocale()
  const { dateLabel, quantityFormat } = formats[locale]
  const { data } = contract
  return <>
    <dl className="nib-contract-facts">
      <div><dt>{t('Stare', 'Status')}</dt><dd>{statusLabels(locale)[data.status]}</dd></div>
      <div><dt>{t('Responsabil', 'Assigned to')}</dt><dd>{data.responsible ?? t('De desemnat', 'Unassigned')}</dd></div>
      <div><dt>{t('Termen de revizuire', 'Review deadline')}</dt><dd>{data.dueDate ? dateLabel(data.dueDate) : t('De stabilit', 'Not set')}</dd></div>
      <div><dt>{t('Tip de acord propus', 'Proposed agreement type')}</dt><dd>{data.agreementType ?? t('De stabilit', 'Not set')}</dd></div>
    </dl>
    <section className="nib-contract-section">
      <h3>{t('Obligații și dovezi', 'Obligations and evidence')}</h3>
      {data.obligations.length === 0 && <p className="nib-offer-muted">{t('Obligațiile urmează să fie înregistrate.', 'No obligations recorded yet.')}</p>}
      {data.obligations.map((item, index) => <div className="nib-contract-box" key={index}>
        <strong>{item.description}</strong>
        {item.dueDate && <p>{t('Termen', 'Due')} {dateLabel(item.dueDate)}</p>}
        {item.evidence.length > 0
          ? <p>{quantityFormat.format(Number(item.verified))} {t('din', 'of')} {quantityFormat.format(Number(item.quantity))} {item.unit} {t('dovedite', 'verified')}</p>
          : <p className="nib-offer-muted">{t('Nicio dovadă înregistrată.', 'No evidence recorded.')}</p>}
        <p><strong>{quantityFormat.format(Number(item.unverified))} {item.unit} {t('neverificate', 'unverified')}</strong></p>
        {item.evidence.length > 0 && <ul>
          {item.evidence.map(entry => <li key={entry.reference}>{entry.description} · {entry.reference} · {quantityFormat.format(Number(entry.quantity))} {item.unit}</li>)}
        </ul>}
      </div>)}
    </section>
    <section className="nib-contract-section">
      <h3>{t('Drepturi', 'Usage rights')}</h3>
      {data.rights.length === 0 && <p className="nib-offer-muted">{t('Drepturile urmează să fie înregistrate.', 'No usage rights recorded yet.')}</p>}
      {data.rights.map((item, index) => <dl className="nib-contract-box nib-contract-facts" key={index}>
        <div><dt>{t('Titular', 'Rights holder')}</dt><dd>{item.holder}</dd></div>
        <div><dt>Document</dt><dd>{item.document}</dd></div>
        <div><dt>{t('Utilizări', 'Permitted uses')}</dt><dd>{item.uses}</dd></div>
        <div><dt>{t('Teritoriu', 'Territory')}</dt><dd>{item.territory}</dd></div>
        <div><dt>{t('Perioadă', 'Period')}</dt><dd>{dateLabel(item.startDate)} – {dateLabel(item.endDate)}</dd></div>
      </dl>)}
    </section>
  </>
}

function ContractWorkspace({ contract, onSaved, onReload }: {
  contract: Contract
  onSaved: (result: Contract) => void
  onReload: () => void
}) {
  const { t, locale } = useLocale()
  const { dateLabel, currency } = formats[locale]
  const [history, setHistory] = useState<Contract>()
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<unknown>()
  const [stale, setStale] = useState(false)
  const displayed = history ?? contract
  const { offerVersion } = contract
  const { terms } = offerVersion

  async function save(data: ContractData) {
    setPending(true)
    setError(undefined)
    setStale(false)
    try {
      const saved = await contractRequest('/' + contract.id + '/versions', { baseVersion: contract.version, data })
      setEditing(false)
      onSaved(saved)
    } catch (failure) {
      if (failure instanceof ContractError && failure.status === 409) {
        setStale(true)
        setError(failure)
      } else setError(failure ?? new Error())
    } finally { setPending(false) }
  }

  async function showVersion(version: number) {
    setError(undefined)
    if (version === contract.version) {
      setHistory(undefined)
      return
    }
    setPending(true)
    try {
      setHistory(await contractRequest('/' + contract.id + '/versions/' + version))
    } catch (failure) {
      setError(failure ?? new Error())
    } finally { setPending(false) }
  }

  return <>
    <h3>{t('Dosar de contract', 'Contract file')}</h3>
    <p className="nib-offer-muted">{t('Tipul acordului și verificările juridice sunt în așteptarea revizuirii umane.', 'Agreement type and legal checks are pending human review.')}</p>
    <details className="nib-offer-private">
      <summary>{t('Oferta de referință', 'Reference offer')} · V{offerVersion.number}</summary>
      <dl className="nib-contract-facts">
        <div><dt>{t('Oportunitate', 'Opportunity')}</dt><dd>{contract.opportunityId}</dd></div>
        <div><dt>{t('Versiune ofertă', 'Offer version')}</dt><dd>{offerVersion.id}</dd></div>
        <div><dt>{t('Proiect', 'Project')}</dt><dd>{terms.title}</dd></div>
        <div><dt>{t('Partener', 'Partner')}</dt><dd>{terms.partnerName}</dd></div>
        <div><dt>{terms.cashPayer === 'organizer' ? t('Onorariu plătit de organizator', 'Fee paid by organizer') : t('Contribuția partenerului', 'Partner contribution')}</dt>
          <dd>{terms.cashAmount === null ? t('De negociat', 'Negotiable') : currency.format(terms.cashAmount)}</dd></div>
        <div><dt>{t('Interes confirmat la', 'Interest confirmed on')}</dt><dd>{dateLabel(offerVersion.interestConfirmedAt)}</dd></div>
        <div><dt>{t('Activare', 'Activation')}</dt><dd>{terms.activation}</dd></div>
        <div><dt>{t('Livrabile din ofertă', 'Offer deliverables')}</dt><dd>{terms.deliverables}</dd></div>
      </dl>
    </details>
    <div className="nib-offer-row">
      <p>{t('Versiunea', 'Version')} {displayed.version} · {dateLabel(displayed.savedAt)}</p>
      {!editing && contract.version > 1 && <label className="nib-contract-version">
        {t('Istoricul contractului', 'Contract history')}
        <select value={displayed.version} disabled={pending} onChange={event => void showVersion(Number(event.target.value))}>
          <option value={contract.version}>V{contract.version} {t('(curentă)', '(current)')}</option>
          {Array.from({ length: contract.version - 1 }, (_, index) => contract.version - index - 1)
            .map(version => <option key={version} value={version}>V{version}</option>)}
        </select>
      </label>}
    </div>
    {error !== undefined && <p role="alert" className="nib-offer-error">{stale ? t('Există o versiune mai nouă. Reîncarcă pentru a o vedea.', 'A newer version is available. Reload to review it.') : errorMessage(error, locale)}</p>}
    {stale && <button className="nib-offer-secondary" type="button" onClick={onReload}>{t('Reîncarcă versiunea curentă', 'Reload current version')}</button>}
    {editing ? <ContractEditor contract={contract} pending={pending} onSave={data => void save(data)}
      onCancel={() => { setEditing(false); setError(undefined); setStale(false) }} />
      : <>
        <ContractRecord contract={displayed} />
        {!history && <button type="button" className="nib-offer-secondary" disabled={pending} onClick={() => setEditing(true)}>{t('Actualizează contractul', 'Update contract')}</button>}
      </>}
  </>
}

export function ContractPanel({ opportunityId, ownerToken, canRequest }: {
  opportunityId: string
  ownerToken: string
  canRequest: boolean
}) {
  const { t, locale } = useLocale()
  const [contract, setContract] = useState<Contract | null>()
  const [error, setError] = useState<unknown>()
  const [pending, setPending] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    void contractRequest('/opportunities/' + encodeURIComponent(opportunityId), undefined, controller.signal)
      .then(result => { if (!controller.signal.aborted) setContract(result) })
      .catch((failure: unknown) => {
        if (controller.signal.aborted) return
        if (failure instanceof ContractError && failure.status === 404) setContract(null)
        else setError(failure ?? new Error())
      })
    return () => controller.abort()
  }, [opportunityId, reload])

  function refresh() {
    setError(undefined)
    setContract(undefined)
    setReload(value => value + 1)
  }

  async function requestContract() {
    setPending(true)
    setError(undefined)
    try {
      setContract(await contractRequest('/requests', { ownerToken }))
    } catch (failure) {
      setError(failure ?? new Error())
    } finally { setPending(false) }
  }

  if (!contract && !canRequest) return null

  return <section className="nib-contract" aria-label="Contract">
    {error !== undefined && <p role="alert" className="nib-offer-error">{errorMessage(error, locale)}</p>}
    {contract === undefined && (error !== undefined
      ? <button className="nib-offer-secondary" type="button" onClick={refresh}>{t('Reîncearcă', 'Retry')}</button>
      : <p role="status">{t('Se verifică dosarul de contract…', 'Checking contract file…')}</p>)}
    {contract === null && <>
      <p className="nib-offer-muted">{t('Cererea deschide un dosar intern pentru revizuire.', 'Requesting a contract opens an internal file for review.')}</p>
      <button className="nib-offer-primary" type="button" disabled={pending} onClick={() => void requestContract()}>
        {pending ? t('Se înregistrează…', 'Requesting…') : t('Solicită contractul', 'Request contract')}
      </button>
    </>}
    {contract && <ContractWorkspace contract={contract} onSaved={setContract} onReload={refresh} />}
  </section>
}
