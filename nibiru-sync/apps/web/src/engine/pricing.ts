import type { Brief, Moment, PriceBreakdown, RightsTier } from './types'

/** Multiplicatori de drepturi [DEMO]. Practica pieței: +20–50% paid, +50–100% perpetuu. */
export const RIGHTS_MULTIPLIER: Record<RightsTier, number> = {
  organic: 1,
  paid30: 1.2,
  paid90: 1.35,
  perpetual: 1.75,
}

export const RIGHTS_LABEL: Record<RightsTier, string> = {
  organic: 'doar organic',
  paid30: 'paid ads 30 de zile',
  paid90: 'paid ads 90 de zile',
  perpetual: 'perpetuu',
}

/** Ordinea nivelurilor, de la cel mai ieftin la cel mai scump. */
export const RIGHTS_ORDER: RightsTier[] = ['organic', 'paid30', 'paid90', 'perpetual']

export function quote(
  moment: Moment,
  rights: RightsTier,
  wantsExclusivity: Brief['wantsExclusivity'],
): PriceBreakdown {
  const rightsMultiplier = RIGHTS_MULTIPLIER[rights]
  const withRights = Math.round(moment.baseFeeEur * rightsMultiplier)
  const rightsEur = withRights - moment.baseFeeEur
  const exclusivityEur = wantsExclusivity ? moment.exclusivityPremiumEur : 0
  return {
    baseEur: moment.baseFeeEur,
    rightsTier: rights,
    rightsMultiplier,
    rightsEur,
    exclusivityEur,
    totalEur: withRights + exclusivityEur,
  }
}

export function formatEur(value: number): string {
  return `${new Intl.NumberFormat('ro-RO').format(value)} €`
}
