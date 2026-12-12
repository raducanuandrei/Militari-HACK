import { formatEur, quote, RIGHTS_LABEL } from './pricing'
import type {
  Brief,
  Check,
  CnaInfo,
  Evaluation,
  ExclusivityLock,
  Moment,
  RuleId,
  Status,
  Talent,
} from './types'
import { STATUS_PRECEDENCE } from './types'

const CNA_FOLLOWERS = 100_000
const CNA_POSTS = 24

const STATUS_FOR_RULE: Partial<Record<RuleId, Status>> = {
  availability: 'UNAVAILABLE',
  date: 'OUT_OF_RANGE',
  city: 'OUT_OF_RANGE',
  age: 'BLOCKED_AGE',
  exclusivity: 'REJECTED_EXCLUSIVITY',
  rights: 'UNCONFIRMED_RIGHTS',
  budget: 'OVER_BUDGET',
}

export function cnaInfo(talent: Talent | undefined): CnaInfo {
  const inScope = !!talent && talent.followersTotal >= CNA_FOLLOWERS && talent.posts12m >= CNA_POSTS
  const notified = !!talent?.cnaNotified
  let message = 'Conținutul se marchează „Publicitate”.'
  if (inScope && !notified) {
    message = `${talent!.name} intră sub Decizia CNA 116/2026 și nu a depus încă notificarea. Verificați înainte de semnare.`
  } else if (inScope) {
    message = `${talent!.name} intră sub Decizia CNA 116/2026 și a depus notificarea.`
  }
  return { inScope, notified, adLabelRequired: true, message }
}

function findLock(brief: Brief, moment: Moment, locks: ExclusivityLock[]): ExclusivityLock | undefined {
  return locks.find(
    (lock) =>
      lock.category === brief.category &&
      lock.holderBrand !== brief.brandName &&
      lock.from <= moment.date &&
      moment.date <= lock.to &&
      ((lock.scope === 'event' && lock.key === moment.eventKey) ||
        (lock.scope === 'talent' && lock.key === moment.talentId)),
  )
}

export function evaluate(
  brief: Brief,
  moment: Moment,
  locks: ExclusivityLock[],
  talents: Talent[],
): Evaluation {
  const talent = talents.find((t) => t.id === moment.talentId)
  const price = quote(moment, brief.rights, brief.wantsExclusivity)
  const checks: Check[] = []

  const free = moment.slotsTotal - moment.slotsBooked
  checks.push({
    rule: 'availability',
    pass: free > 0,
    message: free > 0 ? `${free}/${moment.slotsTotal} sloturi libere` : 'Toate sloturile sunt rezervate',
  })

  const inRange = brief.dateFrom <= moment.date && moment.date <= brief.dateTo
  checks.push({
    rule: 'date',
    pass: inRange,
    message: inRange
      ? `Data ${moment.date} e în perioada cerută`
      : `Data ${moment.date} e în afara perioadei ${brief.dateFrom} – ${brief.dateTo}`,
  })

  const cityOk = !brief.city || brief.city.trim().toLowerCase() === moment.city.trim().toLowerCase()
  checks.push({
    rule: 'city',
    pass: cityOk,
    message: cityOk ? `Oraș: ${moment.city}` : `Orașul ${moment.city} nu e ${brief.city}`,
  })

  const requiresAdult = brief.adultOnlyProduct || brief.category === 'beer' || brief.category === 'spirits'
  const ageOk = !requiresAdult || moment.audienceMinAge >= 18
  checks.push({
    rule: 'age',
    pass: ageOk,
    message: ageOk
      ? requiresAdult
        ? 'Public exclusiv 18+'
        : 'Fără restricție de vârstă pentru acest produs'
      : `Produs 18+, dar publicul începe de la ${moment.audienceMinAge === 0 ? 'orice vârstă' : `${moment.audienceMinAge} ani`}`,
  })

  const lock = findLock(brief, moment, locks)
  checks.push({
    rule: 'exclusivity',
    pass: !lock,
    message: lock
      ? `Categoria e blocată prin exclusivitate de ${lock.holderBrand} (${lock.from} – ${lock.to})`
      : 'Categoria e liberă',
  })

  const rightsOk = moment.rightsAvailable.includes(brief.rights)
  const rightsPending = moment.rightsPending.includes(brief.rights)
  checks.push({
    rule: 'rights',
    pass: rightsOk,
    message: rightsOk
      ? `Drepturi confirmate: ${RIGHTS_LABEL[brief.rights]}`
      : rightsPending
        ? `${RIGHTS_LABEL[brief.rights]}: cerut, dar neconfirmat de talent/organizator`
        : `${RIGHTS_LABEL[brief.rights]}: nu e oferit pentru acest moment`,
  })

  const overBudgetByEur = Math.max(0, price.totalEur - brief.budgetEur)
  checks.push({
    rule: 'budget',
    pass: overBudgetByEur === 0,
    message:
      overBudgetByEur === 0
        ? `${formatEur(price.totalEur)} în buget`
        : `${formatEur(price.totalEur)}: cu ${formatEur(overBudgetByEur)} peste buget`,
  })

  const failed = new Set(checks.filter((c) => !c.pass).map((c) => STATUS_FOR_RULE[c.rule]))
  const status: Status = STATUS_PRECEDENCE.find((s) => failed.has(s)) ?? 'ELIGIBLE'

  return { momentId: moment.id, status, checks, price, cna: cnaInfo(talent), overBudgetByEur }
}
