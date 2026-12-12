import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Calendar, CheckCircle2, ChevronRight, Coins, Copy, FileText, Info, Send, UserRound } from 'lucide-react'
import { invitation, eventLabel } from './discoveryModel'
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
  if (value === null) return <p className="nb-small">{label} neevaluat{inverse ? '' : 'ă'}</p>
  const positive = inverse ? 100 - value : value
  const tone = positive >= 67 ? 'green' : positive >= 34 ? 'amber' : 'red'
  const level = inverse
    ? (tone === 'green' ? 'Mai puține necunoscute' : tone === 'amber' ? 'De clarificat' : 'Multe necunoscute')
    : (tone === 'green' ? 'Semnale bune' : tone === 'amber' ? 'De explorat' : 'Puține dovezi')
  const band = tone === 'green' ? 3 : tone === 'amber' ? 2 : 1
  return <div className="nb-score" data-tone={tone}>
    <p>{label}<span><b>{level}</b></span></p>
    <div className="nb-score-track" aria-hidden="true">
      <div style={{ width: (band * 100 / 3) + '%' }} />
    </div>
  </div>
}

export function Scoreboard({ partner, kind }: { partner: Partner; kind: TargetKind }) {
  if (kind === 'artist') return null
  const title = kind === 'brand' ? 'Buget' : 'Onorariu'
  if (partner.live) return <div className="nb-live-evidence">
    <strong>Wikidata · fără scor estimat</strong>
    <p className="nb-cost">{title} de confirmat</p>
  </div>
  return <>
    <Score label="Potrivire în catalog" value={partner.fit} />
    <Score label="Condiții de colaborare" value={partner.risk} inverse />
    <p className="nb-cost">{title} {partner.costEur === null ? 'de confirmat' : `: ${partner.costEur.toLocaleString('ro-RO')} €`}</p>
  </>
}

export function PartnerReasons({ partner, brief }: { partner: Partner; brief?: Brief }) {
  if (brief?.targetKind === 'artist') return <ArtistFit partner={partner} brief={brief} />
  // For LIVE results the first pro is a verified match; the proposal is an
  // idea, not evidence. The first con is a question to resolve in negotiation.
  const pro = partner.live ? partner.pros[0] || partner.category : partner.pros[1] || partner.pros[0]
  return <div className="nb-procontra">
    <div className="nb-reason"><h3>PRO</h3><p>{pro || partner.rationale}</p></div>
    <div className="nb-reason"><h3>CONTRA</h3><p>{partner.cons[0] || partner.concern || 'Interesul și disponibilitatea rămân de confirmat.'}</p></div>
  </div>
}

type DraftProps = { draft?: string; saveDraft?: (message: string) => void }

function Contact({ brief, partner, preview, channel, draft, saveDraft }: DraftProps & { brief: Brief; partner: Partner; preview: boolean; channel: string }) {
  const [localMessage, setLocalMessage] = useState(() => invitation(brief, partner))
  const message = draft ?? localMessage
  const [notice, setNotice] = useState('')
  const [showEmail, setShowEmail] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  async function copy() {
    try {
      await navigator.clipboard.writeText(message)
      setNotice('Mesaj copiat. Nu a fost trimis.')
    } catch {
      input.current?.select()
      setNotice('Copiază manual textul selectat.')
    }
  }
  return <div className="nb-contact">
    <label>Invitație pentru {partner.name}
      <textarea className="nb-input" value={message} ref={input} rows={9} onChange={(event) => { (saveDraft ?? setLocalMessage)(event.target.value); setNotice('') }} />
    </label>
    <button className="nb-button" type="button" disabled={!message.trim()} onClick={copy}><Copy size={17} aria-hidden="true" /> Copiază mesajul</button>
    <p className="nb-small" role="status">{notice || (channel ? 'Poți modifica textul înainte să îl copiezi. Tu alegi când îl trimiți.' : 'Verifică unde primește partenerul propuneri înainte de a trimite mesajul.')}</p>
    {!preview && <button className="nb-button" type="button" disabled={!message.trim()} aria-expanded={showEmail} onClick={() => setShowEmail(open => !open)}>
      <Send size={17} aria-hidden="true" />{showEmail ? 'Închide editorul de e-mail' : 'Pregătește e-mailul'}
    </button>}
    {showEmail && !preview && <GmailOutreach subject={`Propunere pentru ${partner.name}`} invitation={message} />}
    {preview
      ? <p className="nb-small nb-preview-notice">În versiunea de test poți copia invitația, dar nu poți seta un memento.</p>
      : <WatchFollowup brief={brief} partnerName={partner.name} />}
  </div>
}

export function PartnerDialog({ preview, batch, brief, partner, contact, onClose, onAnalyze, draft, saveDraft }: DraftProps & {
  preview: boolean
  batch: ReturnType<typeof useResearch>
  brief: Brief; partner: Partner; contact: boolean; onClose: () => void; onAnalyze: () => void
}) {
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
      <div className="nb-brand"><img width="34" height="34" src={projectAsset('nibiru-mark.svg')} alt="" />Nibiru Sync <span className="nb-kicker">{partner.live ? 'LIVE · Wikidata' : 'Catalog'}</span></div>
      <header className="nb-identity">
        {partner.portrait && !failed
          ? <a href={partner.portrait.creditUrl} aria-label={media ? 'Imaginea pe Wikimedia Commons: ' + media.title : undefined} target="_blank" rel="noopener noreferrer"><img data-logo={partner.portrait.logo} referrerPolicy="no-referrer" src={partner.portrait.url} alt={media ? "" : partner.portrait.credit} onError={() => setFailed(true)} /></a>
          : <span aria-hidden="true">{partner.name.slice(0, 2)}</span>}
        <div><span className="nb-label">{partner.live ? 'Profil public' : 'Raport din catalog'}</span><h1 tabIndex={-1} id="nb-report-name">{partner.name}</h1><p>{partner.category}</p></div>
      </header>
      {media && !failed && <div className="nb-image-attribution">
        <a href={partner.portrait?.creditUrl} target="_blank" rel="noopener noreferrer">{media.artist}</a>
        <a href={media.licenseUrl} target="_blank" rel="noopener noreferrer">{media.license}</a>
      </div>}
      <div className="nb-brief-context">
        <p>Eveniment: <strong>{eventLabel(brief)}</strong></p>
        <p>{brief.category} · Obiectiv: {brief.goal}</p>
      </div>
      <section className="nb-panel">
        <span className="nb-icon"><CheckCircle2 aria-hidden="true" /></span>
        <div><h2>{partner.live ? 'Analiză Gemini' : 'De ce s-ar potrivi'}</h2>
          {brief.targetKind === 'artist'
            ? <ArtistFit partner={partner} brief={brief} report />
            : <><p>{partner.rationale}</p>{partner.live && <PartnerReasons partner={partner} />}</>}
          {partner.live && <a className="nb-site" href={partner.evidence[0].url} target="_blank" rel="noopener noreferrer">Verifică profilul pe Wikidata <ArrowUpRight size={14} aria-hidden="true" /></a>}
        </div>
      </section>
      {(!partner.portrait || failed) && hasCover(sample)
        ? <MusicCover key={sample.url} clip={sample} />
        : sample && <section className="nb-panel">
        <span className="nb-icon"><ArrowUpRight aria-hidden="true" /></span>
        <div><h2>Ascultă pe YouTube</h2><a className="nb-site" href={sample.url} target="_blank" rel="noopener noreferrer">{sample.title} <ArrowUpRight size={14} aria-hidden="true" /></a></div>
      </section>}
      <section className="nb-panel">
        <span className="nb-icon"><Calendar aria-hidden="true" /></span>
        <div><h2>Ce trebuie confirmat</h2>
          <div className="nb-tags">
            <span><Coins size={15} aria-hidden="true" />{brief.targetKind === 'brand' ? 'Contribuția sponsorului' : 'Onorariul'}</span>
            <span><Calendar size={15} aria-hidden="true" />Disponibilitatea{brief.eventDate && ' pe ' + brief.eventDate.split('-').reverse().join('.')}</span>
          </div>
        </div>
      </section>
      <section className="nb-panel nb-panel-contact">
        <span className="nb-icon"><Send aria-hidden="true" /></span>
        <div>
          <h2>Contact · {partner.name}</h2>
          {partner.contactUrl && <a className="nb-site" href={partner.contactUrl} target="_blank" rel="noopener noreferrer"><UserRound size={17} aria-hidden="true" /> Pagină profesională <ArrowUpRight size={14} aria-hidden="true" /></a>}
          {homepage && homepage !== partner.contactUrl && <a className="nb-site" href={homepage} target="_blank" rel="noopener noreferrer">Site oficial <ArrowUpRight size={14} aria-hidden="true" /></a>}
          {!channel && <p>Nu am găsit un canal profesional verificat. Confirmă destinatarul înainte de trimitere.</p>}
        </div>
        <details ref={contactRef}>
          <summary><FileText size={17} aria-hidden="true" />Editează invitația <ChevronRight size={15} aria-hidden="true" /></summary>
          <Contact draft={draft} saveDraft={saveDraft} brief={brief} partner={partner} preview={preview} channel={channel} />
        </details>
      </section>
      <details className="nb-panel nb-sources">
        <summary><Info aria-hidden="true" /> Surse și criterii <ChevronRight size={20} aria-hidden="true" /></summary>
        {partner.live
          ? <p>Fișa Wikidata descrie profilul public. Ideile generate de Gemini nu sunt declarații ale partenerului. Nu estimăm un scor sau un tarif.</p>
          : brief.targetKind === 'artist'
            ? <p>Un precedent public nu confirmă disponibilitatea, onorariul sau interesul artistului. Ideea de colaborare este o propunere.</p>
            : <><h3>Cum interpretăm scorurile</h3>
            <p>Potrivirea indică asemănările cu exemplele din catalog. Riscul reflectă detaliile neconfirmate (tarif, dată, canal de contact) și lipsa precedentelor relevante, nu reputația sau probabilitatea de succes.</p></>}
        {otherPros.length > 0 && <><h3>Pro</h3>{otherPros.map((text, i) => <p key={i}>{text}</p>)}</>}
        {otherCons.length > 0 && <><h3>{partner.live ? 'De clarificat' : 'Contra'}</h3>{otherCons.map((text, i) => <p key={i}>{text}</p>)}</>}
        {!partner.live && brief.targetKind !== 'artist' && <><h3>Idee pentru colaborare</h3><p>{partner.activation}</p></>}
        <h3>{partner.live ? 'Date publice · Wikidata CC0' : 'Precedente publice'}</h3>
        {partner.evidence.map(source => <div key={source.url}>
          <a className="nb-site" href={source.url} target="_blank" rel="noopener noreferrer">{source.title} <ArrowUpRight size={15} aria-hidden="true" /></a>
          <p>{source.detail}</p>
        </div>)}
        {media ? <>
          <h3>Imagine · Wikimedia Commons</h3>
          <a className="nb-site" href={partner.portrait?.creditUrl} target="_blank" rel="noopener noreferrer">{media.title} <ArrowUpRight size={14} aria-hidden="true" /></a>
          <p>Autor: {media.artist} · <a href={media.licenseUrl} target="_blank" rel="noopener noreferrer">{media.license}</a></p>
          <p>{partner.portrait?.logo ? 'Siglă afișată integral.' : 'Imagine reîncadrată pe ecran.'} Doar pentru identificare. Nu indică un acord cu organizatorul.</p>
        </> : partner.portrait
          ? <a className="nb-site" href={partner.portrait.creditUrl} target="_blank" rel="noopener noreferrer">{partner.portrait.credit}</a>
          : <p><a className="nb-site" href={`https://commons.wikimedia.org/w/index.php?title=Special%3AMediaSearch&type=image&search=${encodeURIComponent(partner.name)}`} target="_blank" rel="noopener noreferrer">Caută o fotografie pe Wikimedia Commons <ArrowUpRight size={14} aria-hidden="true" /></a></p>}
        <p>{brief.targetKind === 'brand'
          ? 'În ofertă propui o contribuție din partea sponsorului.'
          : 'În ofertă poți cere sau propune un onorariu plătit de organizator. Tariful îl stabilești cu partenerul.'}</p>
      </details>
      {batch.active && <details className="nb-research">
        <summary>Rezultatul web al căutării <ChevronRight size={17} aria-hidden="true" /></summary>
        <BatchResearch state={batch} />
      </details>}
    </div>
    <footer className="nb-card-actions">
      <button type="button" className="nb-button" onClick={onClose}>Înapoi</button>
      <button type="button" className="nb-button nb-primary" aria-label={`${preview ? "Simulează oferta" : "Pregătește oferta"} pentru ${partner.name}`} onClick={onAnalyze}>{preview ? "Simulează oferta" : "Pregătește oferta"}</button>
    </footer>
  </dialog>
}
