import { formatEur, quote, RIGHTS_LABEL, RIGHTS_ORDER } from './pricing'
import { evaluate } from './rules'
import type { Brief, DemoDataset, Evaluation, Suggestion, WindTunnelResult } from './types'

/** Doar regula de buget pică (restul trec): momentul se poate salva cu bani sau cu drepturi mai mici. */
function onlyBudgetFails(ev: Evaluation): boolean {
  const failing = ev.checks.filter((c) => !c.pass)
  return failing.length === 1 && failing[0].rule === 'budget'
}

function onlyRightsAndMaybeBudgetFail(ev: Evaluation): boolean {
  const failing = ev.checks.filter((c) => !c.pass).map((c) => c.rule)
  return failing.includes('rights') && failing.every((r) => r === 'rights' || r === 'budget')
}

export function suggest(brief: Brief, data: DemoDataset, evaluations: Evaluation[]): Suggestion[] {
  const out: Suggestion[] = []
  for (const ev of evaluations) {
    const moment = data.moments.find((m) => m.id === ev.momentId)
    if (!moment) continue

    if (onlyBudgetFails(ev)) {
      out.push({
        momentId: ev.momentId,
        kind: 'raise_budget',
        deltaEur: ev.overBudgetByEur,
        message: `„${moment.title}”: +${formatEur(ev.overBudgetByEur)} la buget`,
      })
      if (brief.wantsExclusivity && ev.price.totalEur - ev.price.exclusivityEur <= brief.budgetEur) {
        out.push({
          momentId: ev.momentId,
          kind: 'drop_exclusivity',
          deltaEur: ev.price.exclusivityEur,
          message: `„${moment.title}”: fără exclusivitate intră în buget (−${formatEur(ev.price.exclusivityEur)})`,
        })
      }
    }

    if (onlyBudgetFails(ev) || onlyRightsAndMaybeBudgetFail(ev)) {
      const cheaper = RIGHTS_ORDER.slice(0, RIGHTS_ORDER.indexOf(brief.rights))
        .reverse()
        .find(
          (tier) =>
            moment.rightsAvailable.includes(tier) &&
            quote(moment, tier, brief.wantsExclusivity).totalEur <= brief.budgetEur,
        )
      if (cheaper) {
        const saved = ev.price.totalEur - quote(moment, cheaper, brief.wantsExclusivity).totalEur
        out.push({
          momentId: ev.momentId,
          kind: 'lower_rights',
          rightsTier: cheaper,
          deltaEur: saved,
          message: `„${moment.title}”: cu ${RIGHTS_LABEL[cheaper]} în loc de ${RIGHTS_LABEL[brief.rights]} intră în buget`,
        })
      }
    }

    if (ev.status === 'UNCONFIRMED_RIGHTS' && moment.rightsPending.includes(brief.rights)) {
      out.push({
        momentId: ev.momentId,
        kind: 'confirm_rights',
        message: `„${moment.title}”: cere confirmarea scrisă pentru ${RIGHTS_LABEL[brief.rights]}`,
      })
    }
  }
  return out
}

export function runWindTunnel(brief: Brief, data: DemoDataset): WindTunnelResult {
  const evaluations = data.moments.map((m) => evaluate(brief, m, data.locks, data.talents))
  const eligibleCount = evaluations.filter((e) => e.status === 'ELIGIBLE').length
  return {
    evaluations,
    eligibleCount,
    globalStatus: eligibleCount > 0 ? 'CONFIRMED' : 'NONE_CONFIRMED',
    suggestions: eligibleCount > 0 ? [] : suggest(brief, data, evaluations),
  }
}
