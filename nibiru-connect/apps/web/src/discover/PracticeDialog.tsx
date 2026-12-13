import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { FileText, RotateCcw, Send } from 'lucide-react'
import { Modal } from '../hub/Common'
import { DealTermsSheet } from '../connect/ConnectedDeal'
import { ContractPreview } from '../connect/ContractPreview'
import { eur, termLimits } from '../connect/memberDeals'
import type { PracticeIdentity } from './practicePartners'
import {
  editPractice, initialPractice, openingTerms, paymentOptions, paymentSchedule, practiceContract,
  practiceRound, readPractice, savePractice, validPractice, type PracticeSession, type PracticeVersion,
} from './practiceDeal'
import { pick, type Language } from './model'
import './practiceDialog.css'

type Props = { demo: PracticeIdentity; lang: Language; viewerId: string | undefined; close: () => void }

export function PracticeDialog(props: Props) {
  return <div className="sd sd-practice-host">
    <Modal title={'Connect · ' + props.demo.member.name + ' · Demo'}
      closeLabel={pick(props.lang, ['Închide simularea', 'Close simulation'])} close={props.close}>
      <PracticeThread {...props} key={(props.viewerId ?? '') + ':' + props.demo.profile.key} />
    </Modal>
  </div>
}

function PracticeTerms({ version, lang }: { version: PracticeVersion; lang: Language }) {
  return <>
    <DealTermsSheet version={version} language={lang} />
    {(version.advance || version.changes) && <dl className="sd-practice-extra">
      {version.advance && <><dt>{pick(lang, ['Etape de plată', 'Payment schedule'])}</dt><dd>{paymentSchedule(version, lang)}</dd></>}
      {version.changes && <><dt>{pick(lang, ['Modificări și anulare', 'Revisions and cancellation'])}</dt><dd>{version.changes}</dd></>}
    </dl>}
  </>
}

function PracticeThread({ demo, lang, viewerId }: Props) {
  const t = (ro: string, en: string) => lang === 'ro' ? ro : en
  const { member, profile } = demo
  const [session, setSession] = useState(() => readPractice(viewerId, demo) ?? initialPractice(demo, lang))
  const [unavailable, setUnavailable] = useState(!viewerId)
  const { messages, versions, acceptedVersion, attachment } = session
  const latest = versions.at(-1)
  const accepted = latest && acceptedVersion === latest.version ? latest : undefined
  const [draft, setDraft] = useState(() => latest ? editPractice(latest) : openingTerms(demo, lang))
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(false)
  const [document, setDocument] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const focusAfterOffer = useRef(false)
  const contract = accepted && document ? practiceContract({ ...demo, requester: session.requester }, accepted) : undefined
  useLayoutEffect(() => {
    // At mount the native dialog is still hidden. Measure after showModal().
    const frame = requestAnimationFrame(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight })
    return () => cancelAnimationFrame(frame)
  }, [messages, attachment])
  useLayoutEffect(() => {
    if (focusAfterOffer.current && !editing) {
      focusAfterOffer.current = false
      next.current?.focus()
    }
  }, [latest, accepted, editing])

  function record(change: Partial<PracticeSession>) {
    const updated = { ...session, ...change, updatedAt: new Date().toISOString() }
    setSession(updated)
    setUnavailable(!savePractice(viewerId, demo, updated))
  }
  function reset() {
    setSession(initialPractice(demo, lang))
    setUnavailable(!savePractice(viewerId, demo, null))
    setEditing(false)
    setMessage('')
  }
  function send(event: FormEvent) {
    event.preventDefault()
    if (!message.trim() || accepted) return
    const reply = latest ? t('Poți modifica termenii printr-o contraofertă. Ce ai vrea să schimbăm?', 'Send a counteroffer to adjust the terms. What would you like to change?')
      : pick(lang, profile.con) + ' ' + t('Ce propui?', 'What do you have in mind?')
    record({ messages: [...messages, { mine: true, text: message.trim() }, { mine: false, text: reply }] })
    setMessage('')
  }
  function propose(event: FormEvent) {
    event.preventDefault()
    if (accepted || !editing) return
    const [offer, counter] = practiceRound(demo, draft, latest)
    if (!counter) return
    focusAfterOffer.current = true
    const change = counter.terms.feeCents !== offer.terms.feeCents
    record({
      messages: [...messages,
        { mine: true, offer: offer.version, text: offer.terms.service },
        { mine: false, offer: counter.version, text: change
          ? t('Păstrăm termenii propuși. Aș ajusta doar suma.', 'Let’s keep those terms. I’d only change the fee.')
          : t('Sunt de acord cu termenii. Îi confirmi și tu?', 'Those terms work for me. Can you confirm?') }],
      versions: [...versions, offer, counter],
    })
    setEditing(false)
  }
  function generate() {
    if (!accepted || attachment) return
    record({ attachment: 'DEMO-' + profile.key + '-v' + accepted.version })
  }

  return <div className="sd-practice">
    <p className="sd-note">{t('Simulare cu răspunsuri automate. Fără mesaje reale sau plăți.', 'Simulated replies. No real messages or payments.')} {unavailable
      ? t('Discuția nu se poate salva în această filă.', 'This tab cannot save the conversation.')
      : t('Discuția rămâne în Connect în această filă.', 'Find this conversation in Connect in this tab.')}</p>
    <div className="sd-practice-columns">
      <section className="sd-stack">
        <h3>{t('Conversație', 'Conversation')}</h3>
        <div ref={log} className="sd-practice-log" role="log" aria-label={t('Mesaje demo', 'Demo messages')}>
          {messages.map(({ mine, text, offer }, i) => {
            const version = offer && versions[offer - 1]
            return <div data-mine={mine} key={i}>
              <strong>{mine ? t('Tu', 'You') : member.name}</strong><p>{text}</p>
              {version && <details><summary>{offer === 1 ? t('Ofertă', 'Offer') : t('Contraofertă', 'Counteroffer')} v{offer} · {eur(version.terms.feeCents, lang)}</summary>
                <PracticeTerms version={version} lang={lang} /></details>}
            </div>
          })}
          {attachment && <div data-mine="true">
            <strong>{t('Ciornă de contract · Demo', 'Contract draft · Demo')}</strong>
            <button type="button" className="sd-action" onClick={() => setDocument(true)}><FileText size={16} aria-hidden />
              {t('Deschide ciorna', 'Open draft')} v{acceptedVersion}</button>
          </div>}
        </div>
        {!accepted && <form onSubmit={send} className="sd-practice-message">
          <input value={message} onChange={event => setMessage(event.target.value)} maxLength={500}
            aria-label={t('Mesaj demo', 'Demo message')} placeholder={t('Scrie un mesaj…', 'Write a message…')} autoComplete="off" />
          <button type="submit" className="sd-action" disabled={!message.trim()} aria-label={t('Trimite mesajul', 'Send message')}><Send size={17} aria-hidden /></button>
        </form>}
      </section>
      <section className="sd-stack">
        <h3>{accepted ? t('Termeni agreați', 'Terms agreed') + ' · v' + accepted.version
          : latest && !editing ? t('Contraofertă', 'Counteroffer') + ' · v' + latest.version : t('Termeni comerciali', 'Commercial terms')}</h3>
        {editing ? <form onSubmit={propose} className="sd-stack">
          <label>{t('Ofertă (EUR)', 'Offer amount (EUR)')}
            <input autoFocus required inputMode="decimal" value={draft.fee} onChange={e => setDraft({ ...draft, fee: e.target.value })} /></label>
          <label>{t('Serviciu', 'Service')}<input required maxLength={termLimits.service} value={draft.service} onChange={e => setDraft({ ...draft, service: e.target.value })} /></label>
          <label>{t('Termen', 'Deadline')}<input type="date" required value={draft.deadline} onChange={e => setDraft({ ...draft, deadline: e.target.value })} /></label>
          <label>{t('Livrabile', 'Deliverables')}<textarea required rows={3} maxLength={termLimits.deliverables} value={draft.deliverables}
            onChange={e => setDraft({ ...draft, deliverables: e.target.value })} /></label>
          <label>{t('Etape de plată', 'Payment schedule')}<select value={draft.advance} onChange={e => setDraft({ ...draft, advance: e.target.value })}>
            {paymentOptions.map(amount => <option key={amount} value={amount}>{!amount ? t('De stabilit', 'To be agreed') : amount === '0'
              ? t('Integral la livrare', 'Full payment on delivery') : amount + t('% avans, restul la livrare', '% upfront, rest on delivery')}</option>)}
          </select></label>
          <label>{t('Drepturi de utilizare', 'Usage rights')}<textarea rows={2} maxLength={termLimits.rights} value={draft.rights}
            onChange={e => setDraft({ ...draft, rights: e.target.value })} /></label>
          <label>{t('Exclusivitate', 'Exclusivity')}<input maxLength={termLimits.exclusivity} value={draft.exclusivity}
            onChange={e => setDraft({ ...draft, exclusivity: e.target.value })} /></label>
          <label>{t('Modificări și anulare', 'Revisions and cancellation')}<textarea rows={2} maxLength={500} value={draft.changes}
            placeholder={t('Ex. o reprogramare cu 7 zile înainte', 'E.g. one reschedule with 7 days’ notice')}
            onChange={e => setDraft({ ...draft, changes: e.target.value })} /></label>
          <div className="sd-actions">
            <button type="submit" className="sd-action sd-primary" disabled={!validPractice(draft)}>
              {latest ? t('Trimite contraoferta', 'Send counteroffer') : t('Trimite oferta', 'Send offer')}</button>
            <button type="button" className="sd-action" onClick={() => setEditing(false)}>{t('Renunță', 'Cancel')}</button>
          </div>
        </form> : <>
          {latest ? <PracticeTerms version={latest} lang={lang} /> : <>
            <strong>{member.service} · {eur(member.feeCents, lang)}</strong>
            <p>{pick(lang, profile.con)}</p>
          </>}
          {accepted ? <button type="button" ref={next} className="sd-action sd-primary" onClick={() => setDocument(true)}>
            <FileText size={17} aria-hidden />{attachment ? t('Vezi contractul demo', 'View demo contract') : t('Generează contract', 'Generate contract')}</button>
            : <div className="sd-actions">
              {latest && <button type="button" ref={next} className="sd-action sd-primary" onClick={() => { focusAfterOffer.current = true; record({ acceptedVersion: latest.version }) }}>
                {t('Acceptă oferta', 'Accept offer')} v{latest.version}</button>}
              <button type="button" className={'sd-action' + (!latest ? ' sd-primary' : '')} onClick={() => {
                setDraft(latest ? editPractice(latest) : openingTerms(demo, lang))
                setEditing(true)
              }}>
                {latest ? t('Contraofertă', 'Counteroffer') : t('Propune o ofertă', 'Propose offer')}</button>
            </div>}
          {latest && <small className="sd-note">{t('Doar simulare. Nu semnezi și nu creezi un dosar real.', 'Simulation only. No signature or real dossier.')}</small>}
        </>}
      </section>
    </div>
    <div className="sd-actions"><button type="button" className="sd-action" onClick={reset}><RotateCcw size={15} aria-hidden />{t('Reia simularea', 'Restart simulation')}</button></div>
    {contract && <ContractPreview input={contract.input} practice={{...contract, generated: Boolean(attachment), onGenerate: generate}} language={lang} close={() => setDocument(false)} />}
  </div>
}
