import type { Category, MomentFormat, Status } from './types'

export const CATEGORY_LABEL: Record<Category, string> = {
  energy_drink: 'Băuturi energizante',
  functional_beverage: 'Băuturi funcționale',
  beer: 'Bere',
  spirits: 'Spirtoase',
  telecom: 'Telecom',
  fintech: 'Fintech / bănci',
  retail: 'Retail',
  fashion: 'Fashion',
  food_delivery: 'Food delivery',
}

export const FORMAT_LABEL: Record<MomentFormat, string> = {
  stage_moment: 'Moment de scenă',
  backstage_reel: 'Reel din backstage',
  tiktok_creator: 'TikTok cu creator',
  instagram_reel: 'Instagram Reel',
  sampling_zone: 'Zonă de sampling',
  dj_drop: 'DJ drop',
}

export const STATUS_LABEL: Record<Status, string> = {
  ELIGIBLE: 'Match confirmat',
  UNAVAILABLE: 'Indisponibil',
  OUT_OF_RANGE: 'Altă dată sau alt oraș',
  BLOCKED_AGE: 'Blocat: public sub 18 ani',
  REJECTED_EXCLUSIVITY: 'Respins: exclusivitate',
  UNCONFIRMED_RIGHTS: 'Neconfirmat: drepturi',
  OVER_BUDGET: 'Peste buget',
}

export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return new Intl.DateTimeFormat('ro-RO', { day: 'numeric', month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, d),
  )
}
