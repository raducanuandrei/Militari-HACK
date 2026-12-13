import { useState } from 'react'
import { Download, Printer } from 'lucide-react'
import { Modal } from '../hub/Common'
import type { ConnectedLanguage } from './memberDeals'
import { makeDraft, types, type Admin, type AdminParty, type ContractKind, type Draft, type DraftInput } from './contractDraft.mjs'
import './contractPreview.css'

const fields: [keyof AdminParty, string][] = [
  ['name','Nume / denumire legală'], ['address','Domiciliu / sediu'], ['registration','Registru, nr. și CUI/CIF'],
  ['representative','Reprezentant și calitate'], ['payment','Date de facturare / plată'],
]
const mark = 'CIORNĂ · NECESITĂ VERIFICARE'
const escape = (t: string) => t.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c))
function printDraft(draft: Draft, report: (status: string) => void) {
  const iframe = document.createElement('iframe')
  iframe.title = 'Tipărire ciornă'
  iframe.className = 'contract-print-frame'
  const meta = '<!doctype html><html lang="ro"><meta charset="utf-8"><title>SYNQ – ciornă de contract</title>'
  const style = '<style>@page{margin:18mm}body{font:11pt/1.48 Arial,sans-serif;color:#142025;margin:0}h1{font-size:20pt}h2{font-size:12pt;break-after:avoid;margin:18px 0 6px}p{white-space:pre-wrap;overflow-wrap:anywhere;orphans:2;widows:2}.mark{font-size:10pt;letter-spacing:.08em;color:#883327}</style>'
  const head = '<p class="mark">'+mark+'</p><h1>'+escape(draft.title)+'</h1><p>Nr. '+escape(draft.number)+' · '+escape(draft.issued)+'</p>'
  iframe.srcdoc = meta + style + '<body>' + head + draft.sections.map(([h,...lines])=>'<h2>'+escape(h)+'</h2>'+lines.map(x=>'<p>'+escape(x)+'</p>').join('')).join('') + '</body></html>'
  iframe.onload = () => {
    try {
      const target = iframe.contentWindow
      if (!target) throw Error()
      target.addEventListener('afterprint', () => iframe.remove(), {once:true})
      target.focus()
      target.print()
    } catch { iframe.remove(); report('Nu s-a putut deschide tipărirea. Poți descărca Word.') }
  }
  document.querySelectorAll('.contract-print-frame').forEach(node => node.remove())
  document.body.append(iframe)
}
export function ContractPreview({input,language,close}: {input: DraftInput; language: ConnectedLanguage; close: () => void}) {
  const t = (ro:string,en:string) => language === 'ro' ? ro : en
  const [kind,select] = useState<ContractKind | ''>('')
  const [admin, setAdmin] = useState<Admin>({})
  const [status, report] = useState('')
  const [busy, setBusy] = useState(false)
  const draft = kind ? makeDraft(input,kind,admin) : null
  const party = (side: 'a' | 'b', role: string) => (
    <fieldset key={side}><legend>{role}</legend>{fields.map(([key,label]) =>
      <label key={key}>{label}<input aria-label={role+' — '+label} maxLength={250} value={admin[side]?.[key] ?? ''}
        onChange={event => {
          const value = event.target.value
          setAdmin(last=>({...last,[side]:{...last[side],[key]:value}}))
        }} /></label>)}</fieldset>
  )
  const word = async () => {
    if (!draft || busy) return
    setBusy(true);report('')
    try {
      const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import('docx')
      const para = (text: string) => new Paragraph({children:text.split('\n').map((line,i)=>new TextRun({text:line,break:i?1:0}))})
      const doc = new Document({title:draft.title,sections:[{children:[
        new Paragraph({children:[new TextRun({text:mark,bold:true,color:'883327'})]}),
        new Paragraph({text:draft.title,heading:HeadingLevel.TITLE}),
        para('Nr. '+draft.number+' · '+draft.issued),
        ...draft.sections.flatMap(([heading,...lines])=>[new Paragraph({text:heading,heading:HeadingLevel.HEADING_1}),...lines.map(para)])
      ]}]})
      const url = URL.createObjectURL(await Packer.toBlob(doc))
      const link = document.createElement('a')
      link.href=url;link.download='SYNQ-Ciorna-'+kind+'-'+draft.version+'.docx';link.click()
      setTimeout(()=>URL.revokeObjectURL(url),5000)
      report(t('Fișierul Word a fost generat.', 'The Word document is ready.'))
    } catch { report(t('Nu s-a putut genera Word. Poți încerca Tipărește / PDF.', 'Could not generate Word. Try Print / PDF.')) }
    finally { setBusy(false) }
  }
  return <Modal title={t("Ciornă de contract", "Draft contract")} close={close} closeLabel={t("Închide","Close")}>
    <div className="contract-preview">
      <div className="contract-preview-summary"><strong>{t('Ofertă acceptată','Accepted offer')} · v{input.acceptedVersion}</strong>
        <p>{t('Termenii provin din oferta acceptată și nu se editează aici. Documentul se generează în română.', 'The terms come from the accepted offer and cannot be changed here. The draft is in Romanian.')}</p>
      </div>
      <label className="contract-kind">{t('Tipul colaborării','Partnership type')}
        <select value={kind} onChange={event => {
          const value = event.target.value
          if (!value || Object.hasOwn(types,value)) {select(value as ContractKind | '');setAdmin({});report('')}
        }}>
          <option value="">{t('Alege șablonul','Select a template')}</option>
          <option value="brand-festival">{t('Brand ↔ Festival','Brand ↔ Festival')}</option>
          <option value="brand-artist">{t('Brand ↔ Artist','Brand ↔ Artist')}</option>
          <option value="artist-festival">{t('Artist ↔ Festival','Artist ↔ Festival')}</option>
        </select>
      </label>
      {kind && draft && <>
      <details className="contract-admin">
        <summary>{t('Completează datele părților și ale documentului','Fill in party and document details')}</summary>
        <p>{t('Datele introduse aici nu se salvează și nu se trimit către SYNQ.','Details entered here are not saved or sent to SYNQ.')}</p>
        <div className="contract-admin-grid">
          <label>Nr. contract<input maxLength={50} value={admin.number ?? ''} onChange={e=>setAdmin({...admin,number:e.target.value})} /></label>
          <label>Data documentului<input type="date" value={admin.issued ?? ''} onChange={e=>setAdmin({...admin,issued:e.target.value})} /></label>
          {party('a', types[kind].roles[0])}{party('b', types[kind].roles[1])}
        </div>
      </details>
      <article className="contract-paper" aria-label="Previzualizare document">
        <span>{mark}</span><h2>{draft.title}</h2><p>Nr. {draft.number} · {draft.issued}</p>
        {draft.sections.map(([heading,...lines])=><section key={heading}><h3>{heading}</h3>{lines.map((text,i)=><p key={i}>{text}</p>)}</section>)}
      </article>
      <div className="contract-export">
        <button type="button" className="btn btn--primary" disabled={busy} onClick={()=>void word()}><Download size={17} />{busy?t('Se generează…','Generating…'):t('Descarcă Word','Download Word')}</button>
        <button type="button" className="btn btn--secondary" onClick={()=>printDraft(draft,report)}><Printer size={17} />{t("Tipărește / PDF","Print / PDF")}</button>
      </div>
      <p role="status">{status}</p>
      <small>{t('Verifică documentul înainte de folosire. Exportul nu trimite și nu semnează contractul.', 'Review the document before use. Export does not send or sign it.')}</small>
      </>}
    </div>
  </Modal>
}
