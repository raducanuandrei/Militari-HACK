import { FORMAT_LABEL, formatDate } from '../engine/labels'
import { formatEur, RIGHTS_LABEL } from '../engine/pricing'
import type { Brief, Evaluation, Moment, MomentFormat, RightsTier } from '../engine/types'
import type { Partner } from './matchData'
import { pick, type Language } from './model'
import { optionLabel } from './options'

type Reason = { label: string; detail: string }
export type Explanation = { summary: string; reasons: Reason[] }

// Use the catalog's actual overlap, not a selected filter: a genre is a
// preference, not a hard constraint. A past example is not a new offer.
export function explainPartner(row: Partner & { briefSummary?: string }, filters: { category: string; goal: string }, lang: Language): Explanation {
  const idea = pick(lang, ['Idee de activare', 'Activation idea'])
  if (row.grounded) return {
    summary: row.rationale,
    reasons: row.grounded.criteria.map(item => ({
      label: pick(lang, item.status === 'supports' ? ['Avantaj', 'Strength'] : ['De verificat', 'Trade-off']),
      detail: item.detail,
    })),
  }
  if (row.live) {
    // Public origin or citizenship does not place the partner at an event.
    // Keep source notes in their original language, like the rest of the report.
    const basis = row.pros[1] || row.evidence[0]?.detail
    return {
      summary: idea + ': ' + row.activation,
      reasons: [
        { label: pick(lang, ['Profil public', 'Public profile']), detail: row.pros[0] || row.category || row.name },
        ...(basis ? [{ label: 'Wikidata', detail: basis }] : []),
      ],
    }
  }

  const evidence = row.evidence[0]
  const summary = evidence?.detail || row.rationale
  const reasons: Reason[] = []
  const context = [optionLabel(lang, filters.category), row.category].filter(Boolean).join(' · ')
  if (context) reasons.push({ label: pick(lang, ['Domeniu', 'Industry']), detail: context })

  const signals = row.pros.filter(line => line !== evidence?.title && line !== summary)
  const isGoal = (text: string) => /^(Merită explorat pentru |A potential fit for )/.test(text)
  const overlap = signals.find(line => !isGoal(line))
  if (overlap) reasons.push({ label: pick(lang, ['În comun', 'Overlap']), detail: overlap })
  const goal = signals.some(isGoal) && filters.goal ? ' · ' + optionLabel(lang, filters.goal) : ''
  reasons.push({ label: idea + goal, detail: row.activation })
  if (row.briefSummary) {
    reasons.unshift({ label: pick(lang, ['Precedent', 'Past work']), detail: summary })
    return { summary: row.briefSummary, reasons }
  }
  return { summary, reasons }
}

const formats: Record<MomentFormat, string> = {
  stage_moment: 'Stage performance', backstage_reel: 'Backstage reel', tiktok_creator: 'TikTok video with a creator',
  instagram_reel: 'Instagram Reel', sampling_zone: 'Sampling zone', dj_drop: 'DJ drop',
}
const rights: Record<RightsTier, string> = {
  organic: 'Organic only', paid30: '30 days of paid ads', paid90: '90 days of paid ads', perpetual: 'Perpetual use',
}

// Only eligible rows call this formatter. Eligibility and the quoted total
// come from the engine; never recalculate matching rules in the description.
export function explainMoment(moment: Moment, ev: Evaluation, brief: Brief, lang: Language): Explanation {
  const en = lang === 'en'
  const format = en ? formats[moment.format] : FORMAT_LABEL[moment.format]
  const audience = moment.audienceMinAge
    ? pick(lang, ['public ', 'ages ']) + moment.audienceMinAge + '+'
    : pick(lang, ['public general', 'general audience'])
  const date = en
    ? new Intl.DateTimeFormat('en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(moment.date))
    : formatDate(moment.date)
  const price = (amount: number) => en ? '€' + amount.toLocaleString('en-GB') : formatEur(amount)
  const remaining = brief.budgetEur - ev.price.totalEur
  const margin = remaining === 0
    ? pick(lang, ['exact în limita bugetului', 'exactly on budget'])
    : pick(lang, [`cu ${price(remaining)} sub buget`, `${price(remaining)} under budget`])
  return {
    summary: `${format} · ${audience} · ${margin}.`,
    reasons: [
      { label: pick(lang, ['Loc și dată', 'Place and date']), detail: `${moment.city}, ${date}` },
      { label: pick(lang, ['Drepturi', 'Usage rights']), detail: (en ? rights[brief.rights] : RIGHTS_LABEL[brief.rights])
        + (brief.wantsExclusivity ? pick(lang, [' · cu exclusivitate', ' · with exclusivity']) : '') },
      { label: pick(lang, ['Buget', 'Budget']), detail: price(ev.price.totalEur) + pick(lang, [' din ', ' of ']) + price(brief.budgetEur) },
    ],
  }
}
