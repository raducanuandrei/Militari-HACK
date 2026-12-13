import { ArrowUpRight, CircleAlert } from 'lucide-react'
import type { ArtistComparison, ArtistResearchReport } from './artistResearch'
import { pick } from './model'
import type { Language } from './model'
import './contextual-research.css'

export function ShortlistStatus({ names, lang }: { names: string[]; lang: Language }) {
  const count = names.length
  return <p className="sd-shortlist-status" role="status">
    {count === 0 ? pick(lang, ['Selectează 2–3 rezultate pentru comparație.', 'Select 2–3 results to compare.'])
      : <><strong>{count}/3</strong> · {names.join(', ')}{count === 1
        ? pick(lang, ['. Mai alege unul.', '. Select one more.'])
        : count === 3 ? pick(lang, ['. Debifează unul pentru a schimba selecția.', '. Deselect one to change the shortlist.']) : ''}</>}
  </p>
}

export function DiscoverActionSlot() {
  // Reserved for a future action. Intentionally not focusable and not a placeholder button.
  return <div className="sd-discover-action-slot" data-discover-action-slot="" aria-hidden="true" />
}

export function ContextualResearch({ research, lang, compact }: { research: ArtistResearchReport; lang: Language; compact?: boolean }) {
  return <section className="sd-stack" aria-label={pick(lang, ['Analiză pentru obiectivul tău', 'Research for your goal'])}>
    <div className="sd-observation">
      <h3>{pick(lang, ['De ce s-ar potrivi', 'Why they could fit'])}</h3>
      <p>{research.interpretation}</p>
    </div>
    <div className="sd-observation sd-check">
      <h3><CircleAlert size={16} aria-hidden />{pick(lang, ['Unde s-ar putea să nu se potrivească', 'Where they might not fit'])}</h3>
      <p>{research.tradeOff}</p>
      {!compact && research.checks.length > 0 && <>
        <p><strong>{pick(lang, ['De confirmat înainte de decizie', 'Confirm before deciding'])}</strong></p>
        <ul className="sd-research-list">{research.checks.map((check, index) => <li key={index}>{check}</li>)}</ul>
      </>}
    </div>
    <div className="sd-observation">
      <h3>{pick(lang, ['Ce arată sursele', 'What the sources show'])}</h3>
      <p className="sd-note">{pick(lang, research.coverage === 'catalog'
        ? ['Precedente documentate. Nu confirmă o colaborare viitoare.', 'Documented precedents. They don’t confirm a future partnership.']
        : ['Identitate publică. Dovezi insuficiente despre potrivire.', 'Public identity. Not enough evidence about fit.'])}</p>
      {research.facts.length > 0 && <ul className="sd-research-list">{research.facts.map(({ text, evidence }, index) => <li key={index}>
        <p>{text}</p>
        <a className="sd-link" href={evidence.url} target="_blank" rel="noreferrer">{evidence.title}<ArrowUpRight size={14} aria-hidden /></a>
      </li>)}</ul>}
    </div>
  </section>
}

export function LiveArtistIdea({ idea, check, lang }: { idea: string; check: string; lang: Language }) {
  return <section className="sd-observation" aria-label={pick(lang, ['Idee de explorat', 'Idea to explore'])}>
    <h3>{pick(lang, ['Idee de explorat', 'Idea to explore'])}</h3>
    <p className="sd-note">{pick(lang, [
      'Sugestie generată de AI. Nu este dovadă de potrivire.',
      'AI-generated suggestion, not evidence of fit. Original suggestion in Romanian.',
    ])}</p>
    <p lang="ro">{idea}</p>
    <p><strong>{pick(lang, ['De verificat: ', 'What to confirm: '])}</strong><span lang="ro">{check}</span></p>
  </section>
}

export function ResearchComparison({ comparison, lang }: { comparison: ArtistComparison; lang: Language }) {
  return <section className="sd-observation">
    <h3>{pick(lang, ['Ce schimbă alegerea', 'What makes the difference'])}</h3>
    <p>{comparison.summary}</p>
    <p className="sd-note"><strong>{pick(lang, ['Cum te decizi: ', 'How to decide: '])}</strong>{comparison.decisionCheck}</p>
    {comparison.criteria.length > 0 && <ul className="sd-research-list">{comparison.criteria.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul>}
  </section>
}
