import { useRef, useState } from 'react'
import { Check, Copy, Send, Mail, X } from 'lucide-react'
import { pick, type Language } from './model'
import type { CollaborationDraft } from './collaborationDraft'
import { invitationStatus, sendInvitation } from './privateInvitation'
import './collaborationEmail.css'

export function CollaborationEmail({ lang, draft, catalogKey }: { lang: Language; draft: CollaborationDraft; catalogKey?: string }) {
  // Edits stay in memory until the user explicitly copies or sends the proposal.
  const [edits, setEdits] = useState<Pick<CollaborationDraft, 'subject' | 'message'>>()
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLTextAreaElement>(null)
  const t = (ro: string, en: string) => pick(lang, [ro, en])
  const current = edits ?? draft
  const [recipient, setRecipient] = useState<string>()
  const [delivery, setDelivery] = useState<'idle' | 'checking' | 'sending' | 'sent' | 'failed' | 'unknown' | 'limited' | 'disabled'>('idle')
  const [retryAt, setRetryAt] = useState<string>()
  const sending = useRef(false)
  const terminal = useRef(false)
  async function show() {
    setStatus('idle')
    dialog.current?.showModal()
    if (!catalogKey || terminal.current || sending.current) return
    setRecipient(undefined)
    setDelivery('checking')
    try {
      const result = await invitationStatus(catalogKey)
      setRecipient(result.available && result.recipient ? result.recipient : undefined)
      setDelivery(result.available && result.recipient ? 'idle' : 'disabled')
    } catch { setDelivery('disabled') }
  }
  async function send() {
    if (!catalogKey || !recipient || sending.current || terminal.current || delivery !== 'idle') return
    sending.current = true
    setDelivery('sending')
    try {
      const result = await sendInvitation(catalogKey, lang, { subject: current.subject, message: current.message }, recipient)
      terminal.current = true
      setDelivery(['sent', 'claimed'].includes(result.status) ? 'sent' : result.status === 'not_sent' ? 'failed' : 'unknown')
    } catch (error) {
      terminal.current = true
      const result = error as {code?: number; retryAt?: string}
      if (result.code === 429) { setRetryAt(result.retryAt); setDelivery('limited') }
      else if ([403, 404, 409].some(code => code === result.code)) setDelivery('failed')
      else setDelivery('unknown')
    } finally { sending.current = false }
  }
  const update = (field: 'subject' | 'message', value: string) => {
    setEdits({ subject: current.subject, message: current.message, [field]: value })
    setStatus('idle')
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(current.message)
      setStatus('copied')
    } catch {
      body.current?.focus()
      body.current?.select()
      setStatus('manual')
    }
  }

  return <>
    <button className="synq-email-action" type="button" aria-haspopup="dialog"
      onClick={() => void show()}>
      <Mail size={17} aria-hidden />{t('Pregătește e-mailul de colaborare', 'Prepare collaboration email')}
    </button>
    <dialog ref={dialog} className="synq-email" lang={lang}
      aria-label={t('E-mail de colaborare', 'Collaboration email')}
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}>
      <div className="synq-email-content">
        <header><h2>{t('E-mail de colaborare', 'Collaboration email')}</h2>
          <button type="button" aria-label={t('Închide', 'Close')} onClick={() => dialog.current?.close()}><X size={20} aria-hidden /></button>
        </header>
        <label>{t('Subiect', 'Subject')}
          <input value={current.subject} maxLength={160} disabled={delivery === 'sending'} onChange={event => update('subject', event.target.value)} />
        </label>
        <label>{t('Mesaj', 'Message')}
          <textarea ref={body} aria-label={t('Mesaj', 'Message')} rows={10} maxLength={2000} disabled={delivery === 'sending'} value={current.message} onChange={event => update('message', event.target.value)} />
        </label>
        <p className="synq-email-note" role="status">{status === 'copied' ? t('Mesaj copiat.', 'Message copied.')
          : status === 'manual' ? t('Text selectat. Alege „Copiază” din meniu sau folosește Ctrl+C ori ⌘C.', 'Text selected. Choose Copy from the menu or press Ctrl+C or ⌘C.')
          : recipient
            ? t('Emailul conține doar invitația. Propunerea se vede după autentificare în SYNQ.', 'The email contains only an invitation. The proposal is visible after signing in to SYNQ.')
            : catalogKey
              ? t('Trimiterea nu este disponibilă pentru acest profil. Poți copia propunerea.', 'Sending is not available for this profile. You can copy the proposal.')
              : t('Poți copia propunerea. Acest exemplu nu trimite emailuri.', 'You can copy the proposal. This example does not send emails.')}</p>
        {recipient && <p className="synq-email-note">{t('Invitația va fi trimisă către ', 'The invitation will be sent to ')}<b>{recipient}</b>.</p>}
        <p className="synq-email-note" role="status">{delivery === 'checking' ? t('Verificăm dacă putem trimite…', 'Checking whether sending is available…')
          : delivery === 'sending' ? t('Se trimite invitația…', 'Sending the invitation…')
          : delivery === 'sent' ? t('Invitația a fost preluată pentru livrare.', 'The invitation was accepted for delivery.')
          : delivery === 'failed' ? t('Invitația nu a fost trimisă.', 'The invitation was not sent.')
          : delivery === 'unknown' ? t('Trimiterea nu a putut fi confirmată. SYNQ nu retrimite automat.', 'Sending could not be confirmed. SYNQ does not automatically retry.')
          : delivery === 'limited' ? t('Poți trimite din nou după 72 de ore.', 'You can send again after 72 hours.') +
            (retryAt ? ' ' + new Date(retryAt).toLocaleString(lang) : '') : ''}</p>
        <footer>
          <button type="button" className={recipient ? undefined : 'synq-email-action'} disabled={!current.message.trim()} onClick={copy}>
            {status === 'copied' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {t('Copiază mesajul', 'Copy message')}
          </button>
          {recipient && <button type="button" className="synq-email-action"
            disabled={delivery !== 'idle' || !current.subject.trim() || !current.message.trim()}
            onClick={() => void send()}>
            <Send size={16} aria-hidden />{t('Trimite invitația', 'Send invitation')}
          </button>}
        </footer>
      </div>
    </dialog>
  </>
}
