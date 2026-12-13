import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Download, FileText, Printer } from 'lucide-react'
import { Modal } from '../hub/Common'
import type { ConnectedLanguage } from './memberDeals'
import { makeDraft, types, type Admin, type AdminParty, type ContractKind, type Draft, type DraftInput } from './contractDraft.mjs'
import './contractPreview.css'

const fields: [keyof AdminParty, string, string][] = [
  ['address','Domiciliu / sediu','Registered address'],
  ['registration','Registru, nr. și CUI/CIF','Registration and tax IDs'],
  ['representative','Reprezentant și calitate','Representative and capacity'],
  ['payment','Date de facturare / plată','Billing / payment details'],
]
const partyNames: Record<ContractKind, [string,string]> = {
  'brand-brand':['Brand A','Brand B'],
  'brand-creator':['Brand','Content creator / representative'],
  'brand-festival':['Brand','Organizer / Festival'],
  'brand-artist':['Brand','Artist / representative'],
  'artist-festival':['Artist / representative','Organizer / Festival'],
}
const mark = 'CIORNĂ · NECESITĂ VERIFICARE'
const escape = (t: string) => t.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] ?? c))
function printDraft(draft: Draft, report: (status: string) => void, errorMessage: string) {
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
    } catch { iframe.remove(); report(errorMessage) }
  }
  document.querySelectorAll('.contract-print-frame').forEach(node => node.remove())
  document.body.append(iframe)
}
export function ContractPreview({input,language,close,practice}: {input: DraftInput; language: ConnectedLanguage; close: () => void; practice?: { kind: ContractKind; admin: Admin; payment?: string; changes?: string; generated?: boolean; onGenerate?: () => void }}) {
  const t = (ro:string,en:string) => language === 'ro' ? ro : en
  const [kind,select] = useState<ContractKind | ''>(practice?.kind ?? '')
  const [admin, setAdmin] = useState<Admin>(practice?.admin ?? {})
  const [preview, setPreview] = useState(practice?.generated ?? false)
  const [status, report] = useState('')
  const [busy, setBusy] = useState(false)
  const stepHeading = useRef<HTMLHeadingElement>(null)
  const moveFocus = useRef(false)
  useEffect(() => {
    if (moveFocus.current) {
      moveFocus.current = false
      stepHeading.current?.focus()
    }
  }, [preview])
  const draft = kind && preview ? makeDraft(input, kind, admin) : null
  const agreedTerms = input.versions.find(version => version.version === input.acceptedVersion)?.terms
  if (draft && practice) {
    draft.title = 'DEMO · ' + draft.title
    if (practice.payment) draft.sections[3].splice(2, 0, 'Etape de plată: ' + practice.payment)
    if (practice.changes) draft.sections[2].push('Modificări și anulare: ' + practice.changes)
  }
  const roleA = kind ? t(types[kind].roles[0], partyNames[kind][0]) : ''
  const roleB = kind ? t(types[kind].roles[1], partyNames[kind][1]) : ''
  const unresolved = [
    !admin.a?.name?.trim() && t('Denumirea legală a părții A', 'Legal name of party A'),
    !admin.b?.name?.trim() && t('Denumirea legală a părții B', 'Legal name of party B'),
    !admin.issued && t('Data documentului', 'Document date'),
    !admin.number?.trim() && t('Numărul sau referința documentului', 'Document number or reference'),
    (['a', 'b'] as const).some(side => fields.some(([key]) => !admin[side]?.[key]?.trim()))
      && t('Date administrative ale părților, unde se aplică', 'Party administration details, where applicable'),
    !agreedTerms?.rights?.trim() && t('Drepturi de utilizare nespecificate în ofertă', 'Usage rights not specified in the offer'),
    !agreedTerms?.exclusivity?.trim() && t('Exclusivitate nespecificată în ofertă', 'Exclusivity not specified in the offer'),
  ].filter((line): line is string => Boolean(line))
  const updateParty = (side: 'a' | 'b', key: keyof AdminParty, value: string) => {
    setAdmin(last => ({ ...last, [side]: { ...last[side], [key]: value } }))
  }
  const legalName = (side: 'a' | 'b', role: string) => <label key={side}>
    {role} · {t('Nume / denumire legală', 'Legal name')}
    <input aria-label={role + ' — ' + t('Nume / denumire legală', 'Legal name')} maxLength={250}
      value={admin[side]?.name ?? ''} autoComplete="off" onChange={event => updateParty(side, 'name', event.target.value)} />
  </label>
  const party = (side: 'a' | 'b', role: string) => (
    <fieldset key={side}><legend>{role}</legend>{fields.map(([key,ro,en]) =>
      <label key={key}>{t(ro,en)}<input aria-label={role+' — '+t(ro,en)} maxLength={250} value={admin[side]?.[key] ?? ''}
        autoComplete="off" onChange={event => updateParty(side, key, event.target.value)} /></label>)}</fieldset>
  )
  const showDraft = (event: FormEvent) => {
    event.preventDefault()
    if (!kind) return
    report('')
    moveFocus.current = true
    practice?.onGenerate?.()
    setPreview(true)
  }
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
  return <Modal title={(practice ? 'Demo · ' : '') + t("Ciornă de contract", "Draft contract")} close={close} closeLabel={t("Închide","Close")}>
    <div className="contract-preview">
      <div className="contract-preview-summary"><strong>{t('Ofertă acceptată','Accepted offer')} · v{input.acceptedVersion}</strong>
        <p>{t('Suma, livrabilele și termenul sunt preluate din această versiune și nu se schimbă aici.', 'The amount, deliverables and deadline come from this version and cannot be changed here.')}</p>
      </div>
      {!draft ? <form className="contract-guide" onSubmit={showDraft}>
        <h3 ref={stepHeading} tabIndex={-1}>{t('1 din 2 · Date pentru ciornă', '1 of 2 · Draft details')}</h3>
        <label className="contract-kind">{t('Ce tip de colaborare este?', 'What kind of partnership is this?')}
          <select required disabled={Boolean(practice)} value={kind} onChange={event => {
            const value = event.target.value
            if (!value || Object.hasOwn(types,value)) {
              select(value as ContractKind | '')
              setAdmin(last => ({ number: last.number, issued: last.issued }))
              report('')
            }
          }} aria-describedby={!practice && (admin.a || admin.b) ? 'contract-kind-note' : undefined}>
            <option value="">{t('Alege tipul colaborării', 'Choose the partnership type')}</option>
            <option value="brand-brand">Brand ↔ Brand</option>
            <option value="brand-creator">{t('Brand ↔ Creator de conținut','Brand ↔ Content creator')}</option>
            <option value="brand-festival">Brand ↔ Festival</option>
            <option value="brand-artist">Brand ↔ Artist</option>
            <option value="artist-festival">Artist ↔ Festival</option>
          </select>
        </label>
        {!practice && (admin.a || admin.b) && <small id="contract-kind-note">
          {t('Dacă schimbi tipul, datele părților se vor goli.', 'Changing the type clears the party details.')}
        </small>}
        {kind && <>
          <fieldset className="contract-identities"><legend>{t('Cine sunt părțile?', 'Who are the parties?')}</legend>
            {legalName('a', roleA)}{legalName('b', roleB)}
          </fieldset>
          <details className="contract-admin">
            <summary>{t('Dată, referință și alte detalii (opțional)', 'Date, reference and other details (optional)')}</summary>
            <div className="contract-admin-grid">
              <label>{t('Număr / referință','Number / reference')}<input maxLength={50} value={admin.number ?? ''} onChange={e=>setAdmin({...admin,number:e.target.value})} /></label>
              <label>{t('Data documentului','Document date')}<input type="date" value={admin.issued ?? ''} onChange={e=>setAdmin({...admin,issued:e.target.value})} /></label>
              {party('a', roleA)}{party('b', roleB)}
            </div>
          </details>
        </>}
        <small>{t('Poți lăsa câmpurile necompletate: rămân marcate în ciornă. Datele nu se salvează și nu se trimit către SYNQ.',
          'You can leave fields blank: the draft marks them as incomplete. Details are not saved or sent to SYNQ.')}</small>
        <div className="contract-export">
          {practice && <small>{t('În conversație rămân doar termenii agreați, fără datele administrative completate aici.', 'Only the agreed terms stay in the demo chat, not the administrative details entered here.')}</small>}
          <button type="submit" className="btn btn--primary" disabled={!kind}><FileText size={17} aria-hidden />
            {t('Generează ciorna', 'Generate draft')}</button>
        </div>
      </form> : <>
      <h3 ref={stepHeading} tabIndex={-1}>{t('2 din 2 · Verifică și exportă', '2 of 2 · Review and export')}</h3>
      {unresolved.length > 0 && <section className="contract-pending" aria-label={t('De completat sau de verificat', 'Incomplete or to confirm')}>
        <strong>{t('De completat sau de verificat', 'Incomplete or to confirm')}</strong>
        <ul>{unresolved.map(line => <li key={line}>{line}</li>)}</ul>
      </section>}
      <small>{t('Documentul se generează în română. Exportul nu îl trimite și nu îl semnează.',
        'The document is generated in Romanian. Export does not send or sign it.')}</small>
      <div className="contract-export">
        <button type="button" className="btn btn--secondary" disabled={busy} onClick={() => {
          report('')
          moveFocus.current = true
          setPreview(false)
        }}>{t('Înapoi la date', 'Back to details')}</button>
        <button type="button" className="btn btn--primary" disabled={busy} onClick={()=>void word()}><Download size={17} aria-hidden />{busy?t('Se generează…','Generating…'):t('Descarcă Word','Download Word')}</button>
        <button type="button" className="btn btn--secondary" disabled={busy} onClick={()=>printDraft(draft,report,t('Nu s-a putut deschide tipărirea. Poți descărca Word.', 'Could not open printing. You can download Word instead.'))}><Printer size={17} aria-hidden />{t("Tipărește / PDF","Print / PDF")}</button>
      </div>
      <p role="status">{status}</p>
      <article className="contract-paper" lang="ro" aria-label={t("Previzualizare document","Document preview")}>
        <span>{mark}</span><h2>{draft.title}</h2><p>Nr. {draft.number} · {draft.issued}</p>
        {draft.sections.map(([heading,...lines])=><section key={heading}><h3>{heading}</h3>{lines.map((text,i)=><p key={i}>{text}</p>)}</section>)}
      </article>
      </>}
    </div>
  </Modal>
}
