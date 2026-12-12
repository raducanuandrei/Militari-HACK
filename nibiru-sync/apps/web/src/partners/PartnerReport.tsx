import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowUpRight, Calendar, CheckCircle2, ChevronRight, Coins, Copy, FileText, Info, Send, UserRound } from 'lucide-react'
import { invitation, eventLabel } from './discoveryModel'
import type { Brief, Partner, TargetKind } from './discoveryModel'
import { BatchResearch } from './Research'
import type { useResearch } from './useResearch'
import { WatchFollowup } from './Watch'
import { musicPreview } from './musicPreview'

function Score({ label, value, inverse = false }: { label: string; value: number | null; inverse?: boolean }) {
  if (value === null) return <p className="nb-small">{label} neevaluat{inverse ? '' : 'ă'}</p>
  const positive = inverse ? 100 - value : value
  const tone = positive >= 67 ? 'green' : positive >= 34 ? 'amber' : 'red'
  return <div className="nb-score" data-tone={tone}>
    <p>{label}<span><b>{value}</b>/100</span></p>
    <div role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
      <div style={{ width: value + '%' }} />
    </div>
  </div>
}

export function Scoreboard({ partner, kind }: { partner: Partner; kind: TargetKind }) {
  const title = kind === 'brand' ? 'Buget' : 'Onorariu'
  return <>
    <Score label="Potrivire" value={partner.fit} />
    <Score label="Risc de execuție" value={partner.risk} inverse />
    <p className="nb-cost">{title} {partner.costEur === null ? 'de confirmat' : `: ${partner.costEur.toLocaleString('ro-RO')} €`}</p>
  </>
}

function Contact({ brief, partner, preview, channel }: { brief: Brief; partner: Partner; preview: boolean; channel: string }) {
  const [message, setMessage] = useState(() => invitation(brief, partner))
  const [notice, setNotice] = useState('')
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
      <textarea className="nb-input" value={message} ref={input} rows={9} onChange={(event) => { setMessage(event.target.value); setNotice('') }} />
    </label>
    <button className="nb-button" type="button" disabled={!message.trim()} onClick={copy}><Copy size={17} aria-hidden="true" /> Copiază mesajul</button>
    <p className="nb-small" role="status">{notice || (channel ? 'Poți modifica textul înainte să îl copiezi. Tu alegi când îl trimiți.' : 'Verifică unde primește partenerul propuneri înainte de a trimite mesajul.')}</p>
    {preview
      ? <p className="nb-small nb-preview-notice">În versiunea de test poți copia invitația, dar nu poți seta un memento.</p>
      : <WatchFollowup brief={brief} partnerName={partner.name} />}
  </div>
}

export function PartnerDialog({ preview, batch, brief, partner, contact, onClose, onAnalyze }: {
  preview: boolean
  batch: ReturnType<typeof useResearch>
  brief: Brief; partner: Partner; contact: boolean; onClose: () => void; onAnalyze: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const contactRef = useRef<HTMLDetailsElement>(null)
  const [failed, setFailed] = useState(false)
  const channel = partner.contactUrl || (brief.targetKind === 'brand' ? partner.website : '')
  const sample = partner.id ? musicPreview[partner.id] : undefined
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
      <div className="nb-brand">Nibiru Sync <span className="nb-kicker">Catalog</span></div>
      <header className="nb-identity">
        {partner.portrait && !failed
          ? <a href={partner.portrait.creditUrl} target="_blank" rel="noopener noreferrer"><img data-logo={partner.portrait.logo} src={partner.portrait.url} alt={partner.portrait.credit} onError={() => setFailed(true)} /></a>
          : <span aria-hidden="true">{partner.name.slice(0, 2)}</span>}
        <div><span className="nb-label">Raport de compatibilitate</span><h1 tabIndex={-1} id="nb-report-name">{partner.name}</h1><p>{partner.category}</p></div>
      </header>
      <div className="nb-brief-context">
        <p>Eveniment: <strong>{eventLabel(brief)}</strong></p>
        <p>{brief.category} · Obiectiv: {brief.goal}</p>
      </div>
      <section className="nb-panel">
        <span className="nb-icon"><CheckCircle2 aria-hidden="true" /></span>
        <div><h2>De ce s-ar potrivi</h2><p>{partner.rationale}</p></div>
      </section>
      {brief.targetKind === 'artist' && sample && <section className="nb-panel">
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
          {channel ? <a className="nb-site" href={channel} target="_blank" rel="noopener noreferrer"><UserRound size={17} aria-hidden="true" /> {partner.contactUrl ? 'Canal profesional' : 'Pagina oficială'} <ArrowUpRight size={14} aria-hidden="true" /></a> : <p>Canal profesional de verificat</p>}
        </div>
        <details ref={contactRef}>
          <summary><FileText size={17} aria-hidden="true" />Editează invitația <ChevronRight size={15} aria-hidden="true" /></summary>
          <Contact brief={brief} partner={partner} preview={preview} channel={channel} />
        </details>
      </section>
      <details className="nb-panel nb-sources">
        <summary><Info aria-hidden="true" /> Surse și criterii <ChevronRight size={20} aria-hidden="true" /></summary>
        <h3>Cum interpretăm scorurile</h3>
        <p>Potrivirea indică asemănările cu exemplele din catalog. Riscul reflectă detaliile neconfirmate (tarif, dată, canal de contact) și lipsa precedentelor relevante, nu reputația sau probabilitatea de succes.</p>
        {partner.pros.length > 0 && <><h3>Pro</h3>{partner.pros.map((text, i) => <p key={i}>{text}</p>)}</>}
        {partner.cons.length > 0 && <><h3>Contra</h3>{partner.cons.map((text, i) => <p key={i}>{text}</p>)}</>}
        <h3>Idee pentru colaborare</h3><p>{partner.activation}</p>
        <h3>Precedente publice</h3>
        {partner.evidence.map(source => <div key={source.url}>
          <a className="nb-site" href={source.url} target="_blank" rel="noopener noreferrer">{source.title} <ArrowUpRight size={15} aria-hidden="true" /></a>
          <p>{source.detail}</p>
        </div>)}
        {partner.portrait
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
      <button type="button" className="nb-button nb-primary" aria-label={`Pregătește oferta pentru ${partner.name}`} onClick={onAnalyze}>Pregătește oferta</button>
    </footer>
  </dialog>
}
