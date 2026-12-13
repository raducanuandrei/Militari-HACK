import { ArrowUpRight, Mail } from 'lucide-react'
import { pick as t, type Language, type Pair } from './model'
import type { Partner } from './matchData'
import { displayCredit } from './catalogDisplay'
import { PartnerRoute } from './PartnerRoute'
import type { GroundedCriterion } from './groundedCards'

const criteriaLabels: Record<GroundedCriterion['key'], Pair> = {
  audience: ['Public', 'Audience'], delivery: ['Capacitate de livrare', 'Delivery'], precedent: ['Experiență', 'Track record'],
}
const criteriaKeys = ['audience', 'delivery', 'precedent'] as const
const signals: Record<GroundedCriterion['status'], Pair> = {
  supports: ['Argument pro', 'Strength'], partial: ['Parțial', 'Partial'], concern: ['Risc', 'Concern'],
}

export function ResearchInvitation({ lang, hasContact = false }: { lang: Language; hasContact?: boolean }) {
  return <section className="sd-stack sd-invite">
    <button className="sd-action" type="button" disabled><Mail size={16} aria-hidden />{t(lang, ['Invită prin SYNQ', 'Invite through SYNQ'])}</button>
    <p className="sd-note">{hasContact
      ? t(lang, ['Am identificat o adresă profesională. Trimiterea invitațiilor prin SYNQ nu este activă.', 'A business address was identified. Sending SYNQ invitations is not enabled.'])
      : t(lang, ['Nu avem o adresă profesională confirmată pentru această invitație.', 'There is no confirmed business address for this invitation.'])}</p>
  </section>
}

export function PartnerResearch({ qys, row, lang, compact }: { qys?: boolean; row: Partner; lang: Language; compact?: boolean }) {
  const report = row.grounded
  if (!report) return null
  const unknown = t(lang, ['Neconfirmat din sursele disponibile.', 'Not established by the available sources.'])
  const missing = criteriaKeys.filter(key => !report.criteria.some(item => item.key === key))
  const sources = [...new Map(row.evidence.map(item => [item.url, item])).values()]
  return <article className={'sd-stack sd-partner-research' + (compact ? ' sd-panel' : '')}>
    <PartnerRoute route="external" lang={lang} />
    <header>
      <p className="sd-overline">{qys ? 'QYS' : 'GEMINI · GOOGLE SEARCH'}</p>
      <h2>{row.name}</h2>
      <p>{row.rationale}</p>
    </header>
    <section className="sd-stack">
      <h3>{t(lang, ['Scor și dovezi', 'Score vs evidence'])}</h3>
      <div className="sd-research-scores">
        <p>{t(lang, ['Potrivire', 'Fit score'])}<strong>{row.fit == null ? t(lang, ['Fără scor', 'Unscored']) : row.fit + '/100'}</strong></p>
        <p>{t(lang, ['Acoperirea criteriilor', 'Evidence coverage'])}<strong>{report.evidenceCoverage}%</strong></p>
      </div>
      <p className="sd-note">{row.fit == null
        ? t(lang, ['Pentru un scor avem nevoie de toate cele trei criterii și de cel puțin două domenii-sursă. Datele lipsă nu sunt un dezavantaj.', 'Scoring needs all three criteria and at least two source domains. Missing data is not a negative signal.'])
        : t(lang, ['Scorul estimează potrivirea cu obiectivul tău. Acoperirea arată cât din criteriile ponderate are surse, nu șansa de succes.', 'Fit estimates alignment with your goal. Coverage measures how much of the weighted criteria has sources, not the likelihood of success.'])}</p>
      {missing.length > 0 && <p className="sd-research-gaps">
        <b>{t(lang, ['Fără dovezi: ', 'No evidence yet: '])}</b>{missing.map(key => t(lang, criteriaLabels[key])).join(' · ')}
      </p>}
    </section>
    {report.verificationQuestion && <section className="sd-before-offer"><h3>{t(lang, ['Înainte de ofertă', 'Before making an offer'])}</h3><p>{report.verificationQuestion}</p></section>}
    <div className="sd-research-benefits">
      <section><h3>{t(lang, ['Ce câștigi tu', 'What you gain'])}</h3><p>{report.benefitRequester || unknown}</p></section>
      <section><h3>{t(lang, ['Ce câștigă partenerul', 'What they gain'])}</h3><p>{report.benefitPartner || unknown}</p></section>
    </div>
    <section className="sd-stack">
      {report.criteria.map(item => <section key={item.key} className="sd-research-signal">
        <h4>{t(lang, criteriaLabels[item.key])} · {t(lang, signals[item.status])}</h4>
        <p>{item.detail}</p>
        <a className="sd-link" href={item.sourceUrl} target="_blank" rel="noreferrer">{t(lang, ['Sursa', 'Source'])} {1 + sources.findIndex(source => source.url === item.sourceUrl)}<ArrowUpRight size={14} aria-hidden /></a>
      </section>)}
    </section>
    <div className="sd-stack">
      {sources.map((source, i) => <a className="sd-link" key={source.url} href={source.url} target="_blank" rel="noreferrer">{i + 1}. {source.title}<ArrowUpRight size={14} aria-hidden /></a>)}
      {row.portrait && <a className="sd-credit" href={row.portrait.creditUrl} target="_blank" rel="noreferrer">{displayCredit(row.portrait.credit, lang)}</a>}
    </div>
    {!compact && <ResearchInvitation lang={lang} hasContact={!!report.businessSource} />}
  </article>
}
