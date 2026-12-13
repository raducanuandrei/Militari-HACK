import { useState, useRef, type FormEvent } from 'react'
import { BadgeCheck, CalendarDays, FileText } from 'lucide-react'
import { ContractPreview } from './ContractPreview'
import { acceptedContract } from './connectedContract'
import { download } from '../hub/model'
import {
  acceptedSnapshot, assertDeal, connectRequest, ConnectedRequestError, deadlineCalendar, lostConnectAccess, eur, offerTurn, termsToDraft, termLimits, validTerms,
  type ConnectedLanguage, type ConnectedThread, type DealState, type DealVersion, type Draft,
} from './memberDeals'

export function DealTermsSheet({ version, language }: { version: DealVersion; language: ConnectedLanguage }) {
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  const { terms } = version
  return <dl className="synq-c-terms">
    <dt>{t('Serviciu', 'Service')}</dt><dd>{terms.service}</dd>
    <dt>{t('Livrabile', 'Deliverables')}</dt><dd>{terms.deliverables}</dd>
    <dt>{t('Termen', 'Deadline')}</dt><dd><time dateTime={terms.deadline}>
      {new Date(terms.deadline + 'T00:00:00Z').toLocaleDateString(t('ro-RO', 'en-GB'), { dateStyle: 'medium', timeZone: 'UTC' })}
    </time></dd>
    <dt>{t('Drepturi de utilizare', 'Usage rights')}</dt><dd>{terms.rights || t('Nespecificate', 'Not specified')}</dd>
    <dt>{t('Exclusivitate', 'Exclusivity')}</dt><dd>{terms.exclusivity || t('Nespecificată', 'Not specified')}</dd>
    <dt>{t('Valoare ofertă', 'Offer amount')}</dt><dd><strong>{eur(terms.feeCents, language)}</strong></dd>
  </dl>
}

export function ConnectedDeal({
  thread, viewer, language, deal, updateDeal, refresh, goToDossiers, stale, invalidate,
}: {
  thread: ConnectedThread
  viewer: string
  language: ConnectedLanguage
  deal: DealState
  stale: boolean
  invalidate: () => void
  updateDeal: (value: DealState) => void
  refresh: () => void
  goToDossiers?: () => void
}) {
  const t = (ro: string, en: string) => language === 'ro' ? ro : en
  const latest = deal.versions.at(-1)
  const accepted = acceptedSnapshot(deal)
  const contract = acceptedContract(deal,viewer,thread.threadId)
  const [openDossier, setOpenDossier] = useState<string>()
  const [editor, setEditor] = useState<{ draft: Draft; expectedVersion: number }>()
  const [confirmVersion, setConfirmVersion] = useState<number>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState<{ action: 'propose' | 'accept'; version: number }>()
  const active = useRef(false)
  const retry = useRef<{ key: string; id: string } | null>(null)
  const latestVersion = latest?.version ?? 0
  const handleUpdate = (key: keyof Draft, value: string) => setEditor(prev => prev && { ...prev, draft: { ...prev.draft, [key]: value } })
  const locale = t('ro-RO', 'en-GB')

  async function mutate(action: 'propose' | 'accept', expectedVersion: number, draft?: Draft) {
    const terms = draft && validTerms(draft)
    if (stale || !thread.revision || active.current || expectedVersion !== latestVersion || (action === 'propose' && !terms)) return
    active.current = true
    setBusy(true)
    setSuccess(undefined)
    setError('')
    const data = { viewer, revision: thread.revision, expectedVersion, action, ...(terms && { terms }) }
    const key = JSON.stringify(data)
    if (retry.current?.key !== key) retry.current = { key, id: crypto.randomUUID() }
    try {
      const updated = assertDeal(await connectRequest<DealState>('deals/' + encodeURIComponent(thread.threadId), {
        ...data, requestId: retry.current.id,
      }), viewer, thread.threadId)
      updateDeal(updated)
      setSuccess({ action, version: action === 'propose' ? expectedVersion + 1 : expectedVersion })
      setEditor(undefined)
      setConfirmVersion(undefined)
      retry.current = null
    } catch (reason) {
      if (lostConnectAccess(reason)) return invalidate()
      if (reason instanceof ConnectedRequestError && reason.status === 409) {
        setError(t('Oferta sau accesul s-a schimbat. Verifică ultima versiune înainte să continui.',
          'The offer or its access changed. Review the latest version before continuing.'))
        setConfirmVersion(undefined)
        refresh()
      } else {
        setError(t('Modificarea nu a fost confirmată. Poți reîncerca.',
          'The update was not confirmed. You can try again.'))
      }
    } finally {
      active.current = false
      setBusy(false)
    }
  }

  const editable = thread.revision !== null && deal.acceptedVersion === null
  const outdated = editor && editor.expectedVersion !== latestVersion
  const invalid = editor && !validTerms(editor.draft)
  const fieldLabel: Record<Exclude<keyof Draft, 'fee' | 'deadline'>, string> = {
    service: t('Serviciu', 'Service'),
    deliverables: t('Livrabile', 'Deliverables'),
    rights: t('Drepturi de utilizare (opțional)', 'Usage rights (optional)'),
    exclusivity: t('Exclusivitate (opțional)', 'Exclusivity (optional)'),
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (editor) void mutate('propose', editor.expectedVersion, editor.draft)
  }

  return <div className="synq-c-deal">
    <div className="synq-c-deal-heading"><FileText size={17} aria-hidden /><strong>{t('Termeni comerciali', 'Commercial terms')}</strong></div>
    {accepted ? <div className="synq-c-accepted">
      <strong><BadgeCheck size={17} aria-hidden />{t('Termeni agreați', 'Terms agreed')} · v{accepted.version}</strong>
      <small>{t('Contract nesemnat. Nu s-a făcut nicio plată prin SYNQ.', 'Contract unsigned. No payment made through SYNQ.')}</small>
      {contract && <button type="button" className="synq-c-outline" aria-describedby="synq-c-draft-note" onClick={() => setOpenDossier(contract.dossierId)}>
        <FileText size={16} aria-hidden />{t('Generează contract','Generate contract')}
      </button>}
      {contract && <small id="synq-c-draft-note">{t('În doi pași obții o ciornă pentru verificare.', 'Create a draft for review in two steps.')}</small>}
      <DealTermsSheet version={accepted} language={language} />
      <small>{t('Dosar', 'Dossier')} · <code>{deal.dossierId}</code></small>
      <button type="button" className="synq-c-outline" onClick={() => {
        if (deal.dossierId) download('synq-deadline.ics', deadlineCalendar(deal.dossierId, accepted), 'text/calendar;charset=utf-8')
      }}><CalendarDays size={16} aria-hidden />{t('Descarcă termenul (.ics)', 'Download deadline (.ics)')}</button>
      {contract && openDossier === contract.dossierId && <ContractPreview key={contract.dossierId + ':' + contract.acceptedVersion}
        input={contract} language={language} close={() => setOpenDossier(undefined)} />}
      {goToDossiers && <button type="button" className="synq-c-outline" onClick={goToDossiers}>{t('Deschide dosarele', 'Open dossiers')}</button>}
    </div> : latest ? <>
      <small>{t('Ultima versiune', 'Latest version')} · v{latest.version} · {latest.mine ? t('Trimisă', 'Sent') : t('Primită', 'Received')}</small>
      {editable && !stale && <strong role="status">{offerTurn(latest, language)}</strong>}
      <DealTermsSheet version={latest} language={language} />
    </> : thread.feeCents != null ? <p>{t('Tarif publicat (orientativ)', 'Published rate (indicative)')}: <strong>{eur(thread.feeCents, language)}</strong></p>
      : <p>{t('Nicio ofertă încă.', 'No offers yet.')}</p>}

    {editable && !editor && !confirmVersion && <div className="synq-c-actions">
      <button type="button" className="primary" onClick={() => {
        setError('')
        setEditor({ draft: termsToDraft(latest?.terms, thread), expectedVersion: latestVersion })
      }}>{latest?.mine ? t('Revizuiește oferta', 'Revise offer')
        : latest ? t('Contraofertă', 'Counteroffer') : t('Propune o ofertă', 'Propose offer')}</button>
      {latest && !latest.mine && <button className="synq-c-outline" type="button" disabled={stale} onClick={() => { setError(''); setConfirmVersion(latest.version) }}>
        {t('Acceptă oferta', 'Accept offer')} v{latest.version}
      </button>}
    </div>}
    {editable && confirmVersion && latest?.version === confirmVersion && !latest.mine && <div className="synq-c-confirm">
      <strong>{t('Confirmă acceptarea versiunii', 'Confirm acceptance of version')} {confirmVersion}</strong>
      <p>{t('Se va crea dosarul cu termenii acestei versiuni. Nu semnezi și nu plătești acum.', 'This version’s terms go into the dossier. You are not signing or paying now.')}</p>
      <div className="synq-c-actions"><button type="button" disabled={busy || stale} className="primary" onClick={() => void mutate('accept', confirmVersion)}>
        {t('Confirmă acceptarea', 'Confirm acceptance')}
      </button><button type="button" disabled={busy} onClick={() => setConfirmVersion(undefined)}>{t('Renunță', 'Cancel')}</button></div>
    </div>}
    {editable && confirmVersion !== undefined && latest?.version !== confirmVersion && <div className="synq-c-confirm">
      <p role="status">{t('Versiunea s-a schimbat. Revino la ultima ofertă.', 'The version changed. Return to the latest offer.')}</p>
      <button type="button" onClick={() => setConfirmVersion(undefined)}>{t('Revino', 'Go back')}</button>
    </div>}
    {editable && editor && <form className="synq-c-editor" onSubmit={submit}>
      <strong>{latest?.mine ? t('Revizuiește oferta', 'Revise offer')
        : latest ? t('Editează contraoferta', 'Edit counteroffer') : t('Ofertă nouă', 'New offer')}</strong>
      {outdated && <p role="status">{t('A apărut o versiune nouă. Verifică termenii înainte de a continua.', 'A new version arrived. Review the terms before proceeding.')}</p>}
      <label>{fieldLabel.service}<input value={editor.draft.service} maxLength={termLimits.service} required onChange={e => handleUpdate('service', e.target.value)} /></label>
      <label>{t('Ofertă (EUR)', 'Offer amount (EUR)')}<input value={editor.draft.fee} inputMode="decimal" required onChange={e => handleUpdate('fee', e.target.value)} /></label>
      <label><span><CalendarDays size={14} aria-hidden />{t('Termen', 'Deadline')}</span><input type="date" value={editor.draft.deadline} required onChange={e => handleUpdate('deadline', e.target.value)} /></label>
      {(['deliverables', 'rights', 'exclusivity'] as const).map(field => <label key={field}>{fieldLabel[field]}
        <textarea value={editor.draft[field]} rows={field === 'deliverables' ? 3 : 2} required={field === 'deliverables'} maxLength={termLimits[field]}
          onChange={e => handleUpdate(field, e.target.value)} />
      </label>)}
      <small>{t('Suma și termenii de aici vor fi vizibili partenerului. Nu include bugetul intern.', 'The amount and terms here are shared with the partner. Do not include an internal budget.')}</small>
      <div className="synq-c-actions"><button className="primary" type="submit" disabled={Boolean(stale || outdated || busy || invalid)}>
        {latest?.mine ? t('Trimite versiunea nouă', 'Send revision')
          : latest ? t('Trimite contraoferta', 'Send counteroffer') : t('Trimite oferta', 'Send offer')}
      </button><button type="button" disabled={busy} onClick={() => setEditor(undefined)}>{t('Renunță', 'Cancel')}</button></div>
    </form>}
    {!thread.revision && !accepted && <p>{t('Listarea nu mai este activă. Ofertele rămân disponibile pentru citire.', 'The listing is no longer active. Offer history remains readable.')}</p>}
    {error && <p className="synq-c-error" role="alert">{error}</p>}
    {success && success.version === latestVersion && (success.action === 'accept') === Boolean(accepted) && <p role="status">{success.action === 'propose' ? t('Oferta a fost trimisă în Connect.', 'The offer was sent in Connect.')
      : t('Termenii au fost salvați în dosar.', 'The terms were saved to the dossier.')}</p>}
    {!!deal.versions.length && <details>
      <summary>{t('Istoricul negocierii', 'Negotiation history')} · {deal.versions.length}</summary>
      {[...deal.versions].reverse().map(v => <details key={v.version}>
        <summary>v{v.version} · {v.mine ? t('Trimisă', 'Sent') : t('Primită', 'Received')} · <time dateTime={v.sentAt}>
          {new Date(v.sentAt).toLocaleString(locale, { dateStyle: 'short', timeStyle: 'short' })}</time></summary>
        <DealTermsSheet version={v} language={language} />
      </details>)}
    </details>}
  </div>
}
