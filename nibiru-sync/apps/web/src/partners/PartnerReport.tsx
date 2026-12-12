import { useLocale } from '../i18n/locale'
import { optionLabel } from '../i18n/options'
import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Calendar, CheckCircle2, ChevronRight, Coins, Copy, FileText, Info, Send, UserRound } from 'lucide-react'
import { invitation, eventLabel, submittedBrief } from './discoveryModel'
import type { Brief, Partner, TargetKind } from './discoveryModel'
import { BatchResearch } from './Research'
import type { useResearch } from './useResearch'
import { WatchFollowup } from './Watch'
import { MusicCover } from './MusicCover'
import { hasCover } from './clipMetadata'
import { musicPreview } from './musicPreview'
import { projectAsset } from './previewMode'
import { GmailOutreach } from './GmailOutreach'
import { ArtistFit } from './PartnerFit'

function Score({ label, value, inverse = false }: { label: string; value: number | null; inverse?: boolean }) {
  const { t } = useLocale()
  if (value === null) return <p className="nb-small">{label} · {t('Fără evaluare', 'Not assessed')}</p>
  const positive = inverse ? 100 - value : value
  const tone = positive >= 67 ? 'green' : positive >= 34 ? 'amber' : 'red'
  const level = inverse
    ? (tone === 'green' ? t('Mai puține necunoscute', 'Fewer unknowns') : tone === 'amber' ? t('De clarificat', 'Needs clarification') : t('Multe necunoscute', 'Many unknowns'))
    : (tone === 'green' ? t('Semnale bune', 'Strong signals') : tone === 'amber' ? t('De explorat', 'Worth considering') : t('Puține dovezi', 'Limited evidence'))
  const band = tone === 'green' ? 3 : tone === 'amber' ? 2 : 1
  return <div className="nb-score" data-tone={tone}>
    <p>{label}<span><b>{level}</b></span></p>
    <div className="nb-score-track" aria-hidden="true">
      <div style={{ width: (band * 100 / 3) + '%' }} />
    </div>
  </div>
}

export function Scoreboard({ partner, kind }: { partner: Partner; kind: TargetKind }) {
  const { t } = useLocale()
  if (kind === 'artist') return null
  const title = kind === 'brand' ? t('Buget', 'Budget') : t('Onorariu', 'Fee')
  if (partner.live) return <div className="nb-live-evidence">
    <strong>{t('Wikidata · fără scor estimat', 'Wikidata · no estimated score')}</strong>
    <p className="nb-cost">{title} {t('de confirmat', 'unconfirmed')}</p>
  </div>
  return <>
    <Score label={t('Potrivire în catalog', 'Catalog match')} value={partner.fit} />
    <Score label={t('Condiții de colaborare', 'Partnership terms')} value={partner.risk} inverse />
    <p className="nb-cost">{title} {partner.costEur === null ? t('de confirmat', 'unconfirmed') : `: ${partner.costEur.toLocaleString(t('ro-RO', 'en-GB'))} €`}</p>
  </>
}

export function PartnerReasons({ partner, brief }: { partner: Partner; brief?: Brief }) {
  const { t } = useLocale()
  if (brief?.targetKind === 'artist') return <ArtistFit partner={partner} brief={brief} />
  // For LIVE results the first pro is a verified match; the proposal is an
  // idea, not evidence. The first con is a question to resolve in negotiation.
  const pro = partner.live ? partner.pros[0] || partner.category : partner.pros[1] || partner.pros[0]
  return <div className="nb-procontra">
    <div className="nb-reason"><h3>PRO</h3><p>{pro || partner.rationale}</p></div>
    <div className="nb-reason"><h3>{t('CONTRA', 'CON')}</h3><p>{partner.cons[0] || partner.concern || t('Interesul și disponibilitatea rămân de confirmat.', 'Interest and availability must be confirmed.')}</p></div>
  </div>
}

type DraftProps = { draft?: string; saveDraft?: (message: string) => void }

// Only draft from public project details, never internal budget, audience or notes.
function englishInvitation(brief: Brief, partner: Partner) {
  const details = eventLabel(brief)
  const request = brief.targetKind === 'brand'
    ? 'Could we discuss a brand activation and what each team would contribute?'
    : brief.targetKind === 'creator'
      ? 'Could you suggest a content format, your fee and the channels where we could publish it?'
      : 'Could you confirm your availability, fee and technical requirements for a live performance?'
  return `Hello ${partner.name} team,\n\nWe’d like to work with you${details ? ':\n' + details : '.'}\n\n${request}\n\nThank you${brief.title ? ',\nThe team behind ' + brief.title : '!'}`
}

function Contact({ brief, partner, preview, channel, draft, saveDraft }: DraftProps & { brief: Brief; partner: Partner; preview: boolean; channel: string }) {
  const { t } = useLocale()
  const [localMessage, setLocalMessage] = useState<string>()
  const message = draft ?? localMessage ?? t(invitation(brief, partner), englishInvitation(brief, partner))
  const [notice, setNotice] = useState('')
  const [showEmail, setShowEmail] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setNotice(t('Mesaj copiat. Nu a fost trimis.', 'Message copied, not sent.'))
    } catch {
      input.current?.select()
      setNotice(t('Copiază manual textul selectat.', 'Copy the selected text manually.'))
    }
  }
  return <div className="nb-contact">
    <label>{t('Invitație pentru', 'Invitation for')} {partner.name}
      <textarea className="nb-input" value={message} ref={input} rows={9} onChange={(event) => { (saveDraft ?? setLocalMessage)(event.target.value); setNotice('') }} />
    </label>
    <button className="nb-button" type="button" disabled={!message.trim()} onClick={copy}><Copy size={17} aria-hidden="true" /> {t('Copiază mesajul', 'Copy message')}</button>
    <p className="nb-small" role="status">{notice || (channel ? t('Poți modifica textul înainte să îl copiezi. Tu alegi când îl trimiți.', 'Edit before copying. You decide when to send it.') : t('Verifică unde primește partenerul propuneri înainte de a trimite mesajul.', 'Check where the partner accepts proposals before sending.'))}</p>
    {!preview && <button className="nb-button" type="button" disabled={!message.trim()} aria-expanded={showEmail} onClick={() => setShowEmail(open => !open)}>
      <Send size={17} aria-hidden="true" />{showEmail ? t('Închide editorul de e-mail', 'Close email editor') : t('Pregătește e-mailul', 'Prepare email')}
    </button>}
    {showEmail && !preview && <GmailOutreach subject={t('Propunere pentru ', 'Proposal for ') + partner.name} invitation={message} />}
    {preview
      ? <p className="nb-small nb-preview-notice">{t('În versiunea de test poți copia invitația, dar nu poți seta un memento.', 'You can copy the invitation in this preview, but reminders are unavailable.')}</p>
      : <WatchFollowup brief={submittedBrief(brief, t('Proiect fără nume', 'Untitled project'))} partnerName={partner.name} />}
  </div>
}

export function PartnerDialog({ preview, batch, brief, partner, contact, onClose, onAnalyze, draft, saveDraft }: DraftProps & {
  preview: boolean
  batch: ReturnType<typeof useResearch>
  brief: Brief; partner: Partner; contact: boolean; onClose: () => void; onAnalyze: () => void
}) {
  const { t, locale } = useLocale()
  const action = preview ? t('Simulează oferta', 'Simulate offer') : t('Pregătește oferta', 'Prepare offer')
  const ref = useRef<HTMLDialogElement>(null)
  const contactRef = useRef<HTMLDetailsElement>(null)
  const [failed, setFailed] = useState(false)
  const homepage = brief.targetKind === 'brand' || partner.live ? partner.website : ''
  const channel = partner.contactUrl || homepage
  const media = partner.portrait?.commons
  const sample = musicPreview(brief.targetKind, partner)
  const otherPros = partner.live ? partner.pros.slice(1) : partner.pros
  const otherCons = partner.live ? partner.cons.slice(1) : partner.cons
  useLayoutEffect(() => {
    const modal = ref.current!
    modal.showModal()
    if (contact && contactRef.current) {
      contactRef.current.open = true
      contactRef.current.querySelector('summary')?.focus({ preventScroll: true })
      contactRef.current.closest('section')?.scrollIntoView({ block: 'start' })
    } else modal.querySelector('h1')?.focus()
    return () => modal.close()
  }, [contact])

  return <dialog className="nb-report" ref={ref} aria-labelledby="nb-report-name" onCancel={onClose}>
    <div className="nb-report-view">
      <div className="nb-brand"><img width="34" height="34" src={projectAsset('nibiru-mark.svg')} alt="" />SYNQ <span className="nb-kicker">{partner.live ? 'LIVE · Wikidata' : 'Catalog'}</span></div>
      <header className="nb-identity">
        {partner.portrait && !failed
          ? <a href={partner.portrait.creditUrl} aria-label={media ? t('Imaginea pe Wikimedia Commons: ', 'Image on Wikimedia Commons: ') + media.title : undefined} target="_blank" rel="noopener noreferrer"><img data-logo={partner.portrait.logo} referrerPolicy="no-referrer" src={partner.portrait.url} alt={media ? "" : partner.portrait.credit} onError={() => setFailed(true)} /></a>
          : <span aria-hidden="true">{partner.name.slice(0, 2)}</span>}
        <div><span className="nb-label">{partner.live ? t('Profil public', 'Public profile') : t('Raport din catalog', 'Catalog report')}</span><h1 tabIndex={-1} id="nb-report-name">{partner.name}</h1><p>{partner.category}</p></div>
      </header>
      {media && !failed && <div className="nb-image-attribution">
        <a href={partner.portrait?.creditUrl} target="_blank" rel="noopener noreferrer">{media.artist}</a>
        <a href={media.licenseUrl} target="_blank" rel="noopener noreferrer">{media.license}</a>
      </div>}
      <div className="nb-brief-context">
        {eventLabel(brief) && <p>{t('Proiect:', 'Project:')} <strong>{eventLabel(brief)}</strong></p>}
        <p>{optionLabel(locale, brief.category)} · {t('Obiectiv', 'Goal')}: {optionLabel(locale, brief.goal)}</p>
      </div>
      <section className="nb-panel">
        <span className="nb-icon"><CheckCircle2 aria-hidden="true" /></span>
        <div><h2>{partner.live ? t('Analiză Gemini', 'Gemini analysis') : t('De ce s-ar potrivi', 'Why this could work')}</h2>
          {brief.targetKind === 'artist'
            ? <ArtistFit partner={partner} brief={brief} report />
            : <><p>{partner.rationale}</p>{partner.live && <PartnerReasons partner={partner} />}</>}
          {partner.live && <a className="nb-site" href={partner.evidence[0].url} target="_blank" rel="noopener noreferrer">{t('Verifică profilul pe Wikidata', 'Check the Wikidata profile')} <ArrowUpRight size={14} aria-hidden="true" /></a>}
        </div>
      </section>
      {(!partner.portrait || failed) && hasCover(sample)
        ? <MusicCover key={sample.url} clip={sample} />
        : sample && <section className="nb-panel">
        <span className="nb-icon"><ArrowUpRight aria-hidden="true" /></span>
        <div><h2>{t('Ascultă pe YouTube', 'Listen on YouTube')}</h2><a className="nb-site" href={sample.url} target="_blank" rel="noopener noreferrer">{sample.title} <ArrowUpRight size={14} aria-hidden="true" /></a></div>
      </section>}
      <section className="nb-panel">
        <span className="nb-icon"><Calendar aria-hidden="true" /></span>
        <div><h2>{t('Ce trebuie confirmat', 'What to confirm')}</h2>
          <div className="nb-tags">
            <span><Coins size={15} aria-hidden="true" />{brief.targetKind === 'brand' ? t('Contribuția sponsorului', 'Sponsor contribution') : t('Onorariul', 'Fee')}</span>
            <span><Calendar size={15} aria-hidden="true" />{t('Disponibilitatea', 'Availability')}{brief.eventDate && t(' pe ', ' on ') + brief.eventDate.split('-').reverse().join('.')}</span>
          </div>
        </div>
      </section>
      <section className="nb-panel nb-panel-contact">
        <span className="nb-icon"><Send aria-hidden="true" /></span>
        <div>
          <h2>Contact · {partner.name}</h2>
          {partner.contactUrl && <a className="nb-site" href={partner.contactUrl} target="_blank" rel="noopener noreferrer"><UserRound size={17} aria-hidden="true" /> {t('Pagină profesională', 'Professional profile')} <ArrowUpRight size={14} aria-hidden="true" /></a>}
          {homepage && homepage !== partner.contactUrl && <a className="nb-site" href={homepage} target="_blank" rel="noopener noreferrer">{t('Site oficial', 'Official site')} <ArrowUpRight size={14} aria-hidden="true" /></a>}
          {!channel && <p>{t('Nu am găsit un canal profesional verificat. Confirmă destinatarul înainte de trimitere.', 'No verified professional contact found. Confirm the recipient before sending.')}</p>}
        </div>
        <details ref={contactRef}>
          <summary><FileText size={17} aria-hidden="true" />{t('Editează invitația', 'Edit invitation')} <ChevronRight size={15} aria-hidden="true" /></summary>
          <Contact draft={draft} saveDraft={saveDraft} brief={brief} partner={partner} preview={preview} channel={channel} />
        </details>
      </section>
      <details className="nb-panel nb-sources">
        <summary><Info aria-hidden="true" /> {t('Surse și criterii', 'Sources and criteria')} <ChevronRight size={20} aria-hidden="true" /></summary>
        {partner.live
          ? <p>{t('Fișa Wikidata descrie profilul public. Ideile generate de Gemini nu sunt declarații ale partenerului. Nu estimăm un scor sau un tarif.', 'Wikidata describes the public profile. Gemini suggestions are not statements from the partner. No score or fee is estimated.')}</p>
          : brief.targetKind === 'artist'
            ? <p>{t('Un precedent public nu confirmă disponibilitatea, onorariul sau interesul artistului. Ideea de colaborare este o propunere.', 'A public example does not confirm availability, fees or interest. The collaboration idea is a suggestion.')}</p>
            : <><h3>{t('Cum interpretăm scorurile', 'How to read scores')}</h3>
            <p>{t('Potrivirea indică asemănările cu exemplele din catalog. Riscul reflectă detaliile neconfirmate (tarif, dată, canal de contact) și lipsa precedentelor relevante, nu reputația sau probabilitatea de succes.', 'Match reflects similarities to catalog examples. Risk reflects unknown fees, dates, contact details or missing precedents, not reputation or likelihood of success.')}</p></>}
        {otherPros.length > 0 && <><h3>Pro</h3>{otherPros.map((text, i) => <p key={i}>{text}</p>)}</>}
        {otherCons.length > 0 && <><h3>{partner.live ? t('De clarificat', 'Needs clarification') : t('Contra', 'Cons')}</h3>{otherCons.map((text, i) => <p key={i}>{text}</p>)}</>}
        {!partner.live && brief.targetKind !== 'artist' && <><h3>{t('Idee pentru colaborare', 'Collaboration idea')}</h3><p>{partner.activation}</p></>}
        <h3>{partner.live ? t('Date publice · Wikidata CC0', 'Public data · Wikidata CC0') : t('Precedente publice', 'Public examples')}</h3>
        {partner.evidence.map(source => <div key={source.url}>
          <a className="nb-site" href={source.url} target="_blank" rel="noopener noreferrer">{source.title} <ArrowUpRight size={15} aria-hidden="true" /></a>
          <p>{source.detail}</p>
        </div>)}
        {media ? <>
          <h3>{t('Imagine · Wikimedia Commons', 'Image · Wikimedia Commons')}</h3>
          <a className="nb-site" href={partner.portrait?.creditUrl} target="_blank" rel="noopener noreferrer">{media.title} <ArrowUpRight size={14} aria-hidden="true" /></a>
          <p>{t('Autor:', 'Author:')} {media.artist} · <a href={media.licenseUrl} target="_blank" rel="noopener noreferrer">{media.license}</a></p>
          <p>{partner.portrait?.logo ? t('Siglă afișată integral.', 'Full logo shown.') : t('Imagine reîncadrată pe ecran.', 'Image cropped to fit.')} {t('Doar pentru identificare. Nu indică un acord cu organizatorul.', 'Identification only. This does not imply an agreement with the organizer.')}</p>
        </> : partner.portrait
          ? <a className="nb-site" href={partner.portrait.creditUrl} target="_blank" rel="noopener noreferrer">{partner.portrait.credit}</a>
          : <p><a className="nb-site" href={`https://commons.wikimedia.org/w/index.php?title=Special%3AMediaSearch&type=image&search=${encodeURIComponent(partner.name)}`} target="_blank" rel="noopener noreferrer">{t('Caută o fotografie pe Wikimedia Commons', 'Find a photo on Wikimedia Commons')} <ArrowUpRight size={14} aria-hidden="true" /></a></p>}
        <p>{brief.targetKind === 'brand'
          ? t('În ofertă propui o contribuție din partea sponsorului.', 'The offer proposes a contribution from the sponsor.')
          : t('În ofertă poți cere sau propune un onorariu plătit de organizator. Tariful îl stabilești cu partenerul.', 'The offer can request or propose a fee paid by the organizer. Agree the rate directly with your partner.')}</p>
      </details>
      {batch.active && <details className="nb-research">
        <summary>{t('Rezultatul web al căutării', 'Web search results')} <ChevronRight size={17} aria-hidden="true" /></summary>
        <BatchResearch state={batch} />
      </details>}
    </div>
    <footer className="nb-card-actions">
      <button type="button" className="nb-button" onClick={onClose}>{t('Înapoi', 'Back')}</button>
      <button type="button" className="nb-button nb-primary" aria-label={action + t(' pentru ', ' for ') + partner.name} onClick={onAnalyze}>{action}</button>
    </footer>
  </dialog>
}
