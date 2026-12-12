import { useId, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Mail, X } from 'lucide-react'
import { pick, type Language } from './model'
import { mailto, type CollaborationDraft } from './collaborationDraft'
import './collaborationEmail.css'

export function CollaborationEmail({ lang, draft }: { lang: Language; draft: CollaborationDraft }) {
  // Edits stay in memory until the user explicitly copies or opens the draft.
  const [edits, setEdits] = useState<CollaborationDraft>()
  const [status, setStatus] = useState<'idle' | 'copied' | 'manual'>('idle')
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLTextAreaElement>(null)
  const hint = useId()
  const t = (ro: string, en: string) => pick(lang, [ro, en])
  const current = edits ?? draft
  const link = mailto(current)
  const update = (patch: Partial<CollaborationDraft>) => {
    setEdits({ ...current, ...patch })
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
        <label>{t('Destinatar', 'To')}
          <input type="email" autoComplete="off" maxLength={254} aria-describedby={hint}
            aria-invalid={!link} value={current.to} onChange={event => update({ to: event.target.value })} />
        </label>
        <p id={hint} className="synq-email-note">{!link
          ? t('Introdu o singură adresă validă.', 'Enter a single valid email address.')
          : current.to && current.to === draft.to
            ? t('Adresă aprobată pentru colaborări.', 'Approved collaboration address.')
            : !draft.to && !current.to
              ? t('Nu avem o adresă aprobată pentru colaborări. O poți completa manual.', 'No approved collaboration address is available. You can enter one manually.')
              : t('Verifică adresa introdusă manual.', 'Check the address you entered.')}</p>
        <label>{t('Subiect', 'Subject')}
          <input value={current.subject} maxLength={220} onChange={event => update({ subject: event.target.value })} />
        </label>
        <label>{t('Mesaj', 'Message')}
          <textarea ref={body} aria-label={t('Mesaj', 'Message')} rows={10} value={current.message} onChange={event => update({ message: event.target.value })} />
        </label>
        <p className="synq-email-note" role="status">{status === 'copied' ? t('Mesaj copiat.', 'Message copied.')
          : status === 'manual' ? t('Textul este selectat. Apasă ⌘C sau Ctrl+C pentru a-l copia.', 'Text selected. Press ⌘C or Ctrl+C to copy.')
          : t('Verifică numele și textul. Doar tu poți trimite e-mailul din aplicația ta.', 'Check the names and message. Only you can send it from your email app.')}</p>
        <footer>
          <button type="button" disabled={!current.message.trim()} onClick={copy}>
            {status === 'copied' ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
            {t('Copiază mesajul', 'Copy message')}
          </button>
          <button type="button" className="synq-email-action" disabled={!link || !current.subject.trim() || !current.message.trim()}
            onClick={() => { if (link) window.location.assign(link) }}>
            <ExternalLink size={16} aria-hidden />{t('Deschide în aplicația de e-mail', 'Open in email app')}
          </button>
        </footer>
      </div>
    </dialog>
  </>
}
