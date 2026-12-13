import { useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { FileText, RotateCcw, Send } from 'lucide-react'
import { Modal } from '../hub/Common'
import { DealTermsSheet } from '../connect/ConnectedDeal'
import { ContractPreview } from '../connect/ContractPreview'
import { eur, termLimits, termsToDraft, validTerms, type DealVersion } from '../connect/memberDeals'
import type { PracticeIdentity } from './practicePartners'
import { openingTerms, practiceContract, practiceRound } from './practiceDeal'
import { pick, type Language } from './model'
import './practiceDialog.css'

type Props = { demo: PracticeIdentity; lang: Language; close: () => void }

// This dialog has no directory, account, persistence or network transport.
// Reloading, closing the dialog or resetting disposes of the entire session.
export function PracticeDialog(props: Props) {
  const [session, reset] = useState(0)
  return <Modal title={'Connect · ' + props.demo.member.name + ' · Demo'}
    closeLabel={pick(props.lang, ['Închide simularea', 'Close simulation'])} close={props.close}>
    <PracticeThread {...props} key={session} reset={() => reset(n => n + 1)} />
  </Modal>
}

function PracticeThread({ demo, lang, reset }: Props & { reset: () => void }) {
  const t = (ro: string, en: string) => lang === 'ro' ? ro : en
  const { member, profile } = demo
  const [draft, setDraft] = useState(() => openingTerms(demo, lang))
  const [messages, setMessages] = useState<{ mine: boolean; text: string }[]>([
    { mine: false, text: t('Bună!', 'Hi!') + ' ' + member.service + ' · ' + eur(member.feeCents, lang) + '. ' + pick(lang, profile.pro) },
  ])
  const [versions, setVersions] = useState<DealVersion[]>([])
  const [message, setMessage] = useState('')
  const [editing, setEditing] = useState(false)
  const [accepted, setAccepted] = useState<DealVersion>()
  const [document, setDocument] = useState(false)
  const log = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const latest = versions.at(-1)
  const contract = accepted && document ? practiceContract(demo, accepted) : undefined
  useLayoutEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight }, [messages])
  useLayoutEffect(() => {
    if (latest && !editing) next.current?.focus()
  }, [latest, accepted, editing])
  function send(event: FormEvent) {
    event.preventDefault()
    if (!message.trim() || accepted) return
    const reply = latest ? t('Poți accepta propunerea sau îmi poți trimite o altă sumă.', 'You can accept this proposal or send a different amount.')
      : pick(lang, profile.con) + ' ' + t('Ce sumă propui?', 'What amount do you have in mind?')
    setMessages([...messages, { mine: true, text: message.trim() }, { mine: false, text: reply }])
    setMessage('')
  }
  function propose(event: FormEvent) {
    event.preventDefault()
    if (accepted || !editing) return
    const [offer, counter] = practiceRound(demo, draft, latest)
    if (!counter) return
    const line = (version: DealVersion) => ({
      mine: version.mine, text: (version.mine ? t('Ofertă', 'Offer') : t('Contraofertă', 'Counteroffer'))
        + ' v' + version.version + ' · ' + eur(version.terms.feeCents, lang) + ' · ' + version.terms.service,
    })
    setMessages([...messages, line(offer), line(counter)])
    setVersions([...versions, offer, counter])
    setDraft(termsToDraft(counter.terms))
    setEditing(false)
  }
  return <div className="sd-practice">
    <p className="sd-note">{t('Simulare cu răspunsuri automate. Nimic nu se trimite sau se plătește. La închidere, discuția se șterge.',
      'Simulated replies. No messages or payments leave this window. Closing clears the conversation.')}</p>
    <div className="sd-practice-columns">
      <section className="sd-stack">
        <h3>{t('Conversație', 'Conversation')}</h3>
        <div ref={log} className="sd-practice-log" role="log" aria-label={t('Mesaje demo', 'Demo messages')}>
          {messages.map(({ mine, text }, i) => <div data-mine={mine} key={i}>
            <strong>{mine ? t('Tu', 'You') : member.name}</strong><p>{text}</p>
          </div>)}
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
          <label>{t('Termen', 'Deadline')}<input type="date" required value={draft.deadline} onChange={e => setDraft({ ...draft, deadline: e.target.value })} /></label>
          <label>{t('Livrabile', 'Deliverables')}<textarea required rows={3} maxLength={termLimits.deliverables} value={draft.deliverables}
            onChange={e => setDraft({ ...draft, deliverables: e.target.value })} /></label>
          <p className="sd-note">{member.service} · {draft.rights} · {draft.exclusivity}</p>
          <div className="sd-actions">
            <button type="submit" className="sd-action sd-primary" disabled={!validTerms(draft)?.feeCents}>
              {latest ? t('Trimite contraoferta', 'Send counteroffer') : t('Trimite oferta', 'Send offer')}</button>
            <button type="button" className="sd-action" onClick={() => setEditing(false)}>{t('Renunță', 'Cancel')}</button>
          </div>
        </form> : <>
          {latest ? <DealTermsSheet version={latest} language={lang} /> : <>
            <strong>{member.service} · {eur(member.feeCents, lang)}</strong>
            <p>{pick(lang, profile.con)}</p>
          </>}
          {accepted ? <button type="button" ref={next} className="sd-action sd-primary" onClick={() => setDocument(true)}>
            <FileText size={17} aria-hidden />{t('Generează contract', 'Generate contract')}</button>
            : <div className="sd-actions">
              {latest && <button type="button" ref={next} className="sd-action sd-primary" onClick={() => setAccepted(latest)}>
                {t('Acceptă oferta', 'Accept offer')} v{latest.version}</button>}
              <button type="button" className={'sd-action' + (!latest ? ' sd-primary' : '')} onClick={() => setEditing(true)}>
                {latest ? t('Contraofertă', 'Counteroffer') : t('Propune o ofertă', 'Propose offer')}</button>
            </div>}
          {latest && <small className="sd-note">{t('Doar simulare. Nu semnezi și nu creezi un dosar real.', 'Simulation only. No signature or real dossier.')}</small>}
        </>}
      </section>
    </div>
    <div className="sd-actions"><button type="button" className="sd-action" onClick={reset}><RotateCcw size={15} aria-hidden />{t('Reia simularea', 'Restart simulation')}</button></div>
    {contract && <ContractPreview input={contract.input} practice={contract} language={lang} close={() => setDocument(false)} />}
  </div>
}
