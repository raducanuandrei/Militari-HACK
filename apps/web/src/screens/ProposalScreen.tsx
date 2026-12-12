import { ArrowLeft, Braces, Check, Clapperboard, FileDown, Info, Printer } from 'lucide-react'
import { useMemo, useState } from 'react'
import { requestTeaser } from '../api/client'
import { Ticket } from '../components/Ticket'
import { demoDataset } from '../data/demo/dataset'
import { formatDate } from '../engine/labels'
import { buildProposal, proposalToMarkdown, type Proposal } from '../engine/proposal'
import { evaluate } from '../engine/rules'
import type { Brief } from '../engine/types'

function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = Object.assign(document.createElement('a'), { href: url, download: name })
  a.click()
  URL.revokeObjectURL(url)
}

export function ProposalScreen({ brief, momentId, onBack }: { brief: Brief; momentId: string; onBack: () => void }) {
  const moment = demoDataset.moments.find((m) => m.id === momentId)!
  const talent = demoDataset.talents.find((t) => t.id === moment.talentId)
  const ev = useMemo(() => evaluate(brief, moment, demoDataset.locks, demoDataset.talents), [brief, moment])
  const [proposal, setProposal] = useState<Proposal>(() => buildProposal(brief, moment, ev, talent))
  const [teaserState, setTeaserState] = useState<'idle' | 'loading' | 'done'>('idle')
  const [teaserNote, setTeaserNote] = useState<string | null>(null)

  const editSection = (i: number, body: string) =>
    setProposal((p) => ({ ...p, sections: p.sections.map((s, j) => (j === i ? { ...s, body } : s)) }))

  const makeTeaser = async () => {
    if (!moment.teaser) return
    setTeaserState('loading')
    const res = await requestTeaser({ ...moment.teaser, brandName: brief.brandName, adLabel: 'Publicitate', aspect: '9:16' })
    setTeaserState('done')
    if (res.status === 'ready') {
      setProposal((p) => ({ ...p, teaser: { ...p.teaser, status: 'ready', mp4Url: res.mp4Url } }))
      setTeaserNote(null)
    } else {
      setTeaserNote(res.reason)
    }
  }

  const slug = `propunere-${brief.brandName.toLowerCase().replace(/\s+/g, '-')}`
  const [saved, setSaved] = useState<string | null>(null)
  const save = (name: string, content: string, type: string) => {
    download(name, content, type)
    setSaved(name)
  }

  return (
    <section aria-labelledby="proposal-title">
      <header className="page-head">
        <button type="button" className="btn btn--plain back no-print" onClick={onBack}>
          <ArrowLeft aria-hidden size={18} /> Momente
        </button>
        <h1 id="proposal-title" className="page-title">
          Propunerea e gata de verificat
        </h1>
        <p className="page-sub">Citește, schimbă ce vrei, apoi descarc-o. Nimic nu se trimite automat.</p>
      </header>

      <div className="board">
        <article className="doc" aria-label="Propunerea">
          <p className="eyebrow">{proposal.label}</p>
          <h2 className="doc__title">
            {proposal.brand.name} × {proposal.moment.talent}
          </h2>
          <p className="muted">
            {proposal.moment.title} · {proposal.moment.eventName}, {proposal.moment.city}, {formatDate(proposal.moment.date)}
          </p>

          {proposal.sections.map((s, i) => (
            <div key={s.title} className="doc__section">
              <label htmlFor={`sec-${i}`} className="doc__h">
                {s.title}
              </label>
              <textarea id={`sec-${i}`} className="doc__body" value={s.body} onChange={(e) => editSection(i, e.target.value)} />
            </div>
          ))}
        </article>

        <div className="board__side stack">
          <Ticket moment={moment} talent={talent} ev={ev} budgetEur={brief.budgetEur}>
            <button
              type="button"
              className="btn btn--primary btn--block no-print"
              onClick={() => save(`${slug}.md`, proposalToMarkdown(proposal), 'text/markdown')}
            >
              <FileDown aria-hidden size={20} /> Descarcă propunerea
            </button>
            <div className="btn-row no-print">
              <button type="button" className="btn btn--plain" onClick={() => window.print()}>
                <Printer aria-hidden size={18} /> Salvează PDF
              </button>
              <button
                type="button"
                className="btn btn--plain"
                onClick={() => save(`${slug}.json`, JSON.stringify(proposal, null, 2), 'application/json')}
              >
                <Braces aria-hidden size={18} /> Exportă JSON
              </button>
            </div>
            <p className="note no-print" role="status">
              {saved && (
                <>
                  <Check aria-hidden size={16} /> Salvat pe calculator: {saved}. Nu s-a trimis nimic.
                </>
              )}
            </p>
          </Ticket>

          <section className="panel" aria-labelledby="teaser-title">
            <h2 id="teaser-title" className="group__title">
              Teaser 9:16
            </h2>
            {moment.teaser ? (
              <div className="teaser-wrap">
                <div className="teaser">
                  {proposal.teaser.status === 'ready' && proposal.teaser.mp4Url ? (
                    <video src={proposal.teaser.mp4Url} controls playsInline aria-label="Teaser generat" />
                  ) : (
                    <>
                      <span className="ad-label">Publicitate</span>
                      <p className="teaser__hook">„{moment.teaser.hookText}”</p>
                      <p className="hint">
                        {proposal.teaser.durationSec} s · {proposal.brand.name}
                      </p>
                    </>
                  )}
                </div>
                <div className="stack">
                  <p className="hint">Un clip scurt din piesă, cu marcajul „Publicitate”, atașat propunerii.</p>
                  <button type="button" className="btn btn--secondary no-print" onClick={makeTeaser} disabled={teaserState === 'loading'}>
                    <Clapperboard aria-hidden size={18} />
                    {teaserState === 'loading' ? 'Se generează…' : 'Generează teaser'}
                  </button>
                  {teaserNote && (
                    <p className="note" role="status">
                      <Info aria-hidden size={16} /> {teaserNote}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <p className="hint">Momentul ăsta nu are încă o piesă asociată.</p>
            )}
          </section>
        </div>
      </div>
    </section>
  )
}
