import { useRef, useState, type ReactNode } from 'react'
import { ArrowLeft, ArrowUpRight, Copy, Mail, MessageCircle, X } from 'lucide-react'
import { useLocale } from '../i18n/locale'
import { eventLabel, secureUrl, type Brief, type Partner } from './discoveryModel'
import { GmailOutreach } from './GmailOutreach'
import './contactHandoff.css'

export type ContactDraft = {
  partner: Partner
  brief: Brief
  message: string
  saveDraft: (value: string) => void
  close: () => void
}

// Never put the brief or the invitation in the hash, storage, or a search.
// Only a signed-in, writable session mounts a send-capable mail composer.
export function ContactHandoff({ partner, brief, message, saveDraft, close, authenticated, children }: ContactDraft & {
  authenticated: boolean
  children?: ReactNode
}) {
  const { t } = useLocale()
  const [internal, setInternal] = useState(false)
  const [notice, setNotice] = useState<'copied' | 'manual'>()
  const field = useRef<HTMLTextAreaElement>(null)
  const profile = secureUrl(partner.contactUrl)
  const site = secureUrl(partner.website)
  const details = eventLabel(brief)
  function edit(value: string) {
    setNotice(undefined)
    saveDraft(value)
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setNotice('copied')
    } catch {
      field.current?.select()
      setNotice('manual')
    }
  }
  return <section className="nb-destination-panel nb-outreach" aria-labelledby="nb-contact-target">
    <div className="nb-outreach-summary">
      <header>
        <div>
          <h2 id="nb-contact-target">{partner.name}</h2>
          {details && <p className="nb-small">{details}</p>}
        </div>
        <button type="button" className="nb-arrow" aria-label={t('Închide invitația', 'Close invitation')} onClick={close}><X size={20} aria-hidden /></button>
      </header>
      <div className="nb-paths" role="group" aria-label={t('Canal de contact', 'Contact channel')}>
        <button type="button" aria-pressed={!internal} onClick={() => setInternal(false)}><Mail size={18} aria-hidden />{t('E-mail', 'Email')}</button>
        <button type="button" aria-pressed={internal} onClick={() => setInternal(true)}><MessageCircle size={18} aria-hidden />SYNQ</button>
      </div>
      {profile && <a className="nb-site" href={profile} target="_blank" rel="noopener noreferrer">{t('Pagină profesională', 'Professional profile')} <ArrowUpRight size={16} aria-hidden /></a>}
      {site && site !== profile && <a className="nb-site" href={site} target="_blank" rel="noopener noreferrer">{t('Site oficial', 'Official site')} <ArrowUpRight size={16} aria-hidden /></a>}
      {!internal && <p className="nb-small">{t('Verifică adresa profesională a destinatarului. Nu completăm adrese presupuse.', 'Check the recipient’s business email. We never guess addresses.')}</p>}
      <a className="nb-thread-back" href="#discover"><ArrowLeft size={17} aria-hidden />{t('Revino la rezultate', 'Back to results')}</a>
    </div>
    <div className="nb-outreach-editor nib-offer nb-mail-account">
      {authenticated && <div hidden={internal}>
        <GmailOutreach subject={t('Propunere pentru ', 'Proposal for ') + partner.name} invitation={message} onMessageChange={edit}/>
      </div>}
      {(!authenticated || internal) && <>
        {!authenticated && <p className="nb-small">{internal
          ? t('Mesajele interne sunt disponibile între conturi SYNQ verificate. În preview poți doar copia invitația.', 'Internal messages require verified SYNQ accounts. In preview you can only copy your invitation.')
          : t('În preview poți copia invitația. Trimiterea necesită un cont conectat la Gmail.', 'Copy your invitation in preview. Sending requires a connected Gmail account.')}</p>}
        <label className="nib-offer-form">{t('Mesaj pentru partener', 'Message for partner')}
          <textarea ref={field} rows={8} maxLength={authenticated && internal ? 2000 : 4000} value={message} onChange={event => edit(event.target.value)} />
        </label>
        {authenticated && internal && message.length > 2000 && <p role="alert">{t('Scurtează mesajul la 2.000 de caractere pentru SYNQ.', 'Shorten the message to 2,000 characters for SYNQ.')}</p>}
        {authenticated && internal && (children || <p className="nb-small">{t('Nu există un cont verificat pentru acest partener. Folosește e-mailul.', 'No verified account for this partner. Use email instead.')}</p>)}
        <button className="nb-button" type="button" disabled={!message.trim()} onClick={copy}><Copy size={17} aria-hidden />{t('Copiază mesajul', 'Copy message')}</button>
        {notice && <small role="status">{notice === 'copied' ? t('Copiat, nu trimis.', 'Copied, not sent.') : t('Copiază manual textul selectat.', 'Copy the selected text manually.')}</small>}
      </>}
    </div>
  </section>
}
