import { useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Mail, X } from 'lucide-react'
import { pick, type Language } from './model'
import { isInbox, mailto, type CollaborationDraft } from './collaborationDraft'
import './collaborationEmail.css'

export function CollaborationEmail({ lang, draft }: { lang: Language; draft: CollaborationDraft }) {
  // Edits stay in memory until the user explicitly copies or opens the draft.
  const [edits, setEdits] = useState<Pick<CollaborationDraft, 'subject' | 'message'>>()
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLTextAreaElement>(null)
  const t = (ro: string, en: string) => pick(lang, [ro, en])
  const current = edits ?? draft
  // Only the reviewed catalog address from matchDraft may open a mail client.
  // Never save a recipient in editor state or render it in the dialog.
  const approved = isInbox(draft.to)
  const link = approved ? mailto({ ...current, to: draft.to }) : null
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
      onClick={() => { setStatus('idle'); dialog.current?.showModal() }}>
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
          <input value={current.subject} maxLength={220} onChange={event => update('subject', event.target.value)} />
        </label>
        <label>{t('Mesaj', 'Message')}
          <textarea ref={body} aria-label={t('Mesaj', 'Message')} rows={10} value={current.message} onChange={event => update('message', event.target.value)} />
        </label>
        <p className="synq-email-note" role="status">{status === 'copied' ? t('Mesaj copiat.', 'Message copied.')
          : status === 'manual' ? t('Text selectat. Alege „Copiază” din meniu sau folosește Ctrl+C ori ⌘C.', 'Text selected. Choose Copy from the menu or press Ctrl+C or ⌘C.')
          : approved
            ? t('Verifică mesajul înainte să îl trimiți din aplicația ta de e-mail.', 'Review the message before sending it from your email app.')
            : t('Nu avem o adresă de e-mail confirmată. Poți copia mesajul.', 'No confirmed email address yet. You can copy the message.')}</p>
        <footer>
          <button type="button" className={approved ? undefined : 'synq-email-action'} disabled={!current.message.trim()} onClick={copy}>
            {status === 'copied' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {t('Copiază mesajul', 'Copy message')}
          </button>
          {approved && <button type="button" className="synq-email-action" disabled={!link || !current.subject.trim() || !current.message.trim()}
            onClick={() => { if (link) window.location.assign(link) }}>
            <ExternalLink size={16} aria-hidden />{t('Deschide în aplicația de e-mail', 'Open in email app')}
          </button>}
        </footer>
      </div>
    </dialog>
  </>
}
