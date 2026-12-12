// Contractul comun al motorului Nibiru Sync.
// Regulile sunt deterministe: aceeași intrare dă mereu aceeași evaluare.
// AI-ul nu decide niciodată eligibilitatea; doar extrage brief-ul și redactează text.

export type RightsTier = 'organic' | 'paid30' | 'paid90' | 'perpetual'

export type Category =
  | 'energy_drink'
  | 'functional_beverage'
  | 'beer'
  | 'spirits'
  | 'telecom'
  | 'fintech'
  | 'retail'
  | 'fashion'
  | 'food_delivery'

export type MomentFormat =
  | 'stage_moment'
  | 'backstage_reel'
  | 'tiktok_creator'
  | 'instagram_reel'
  | 'sampling_zone'
  | 'dj_drop'

export interface Talent {
  id: string
  name: string
  kind: 'artist' | 'creator'
  /** urmăritori cumulați pe toate platformele (Decizia CNA 116/2026 îi cumulează) */
  followersTotal: number
  /** materiale audiovizuale publicate în ultimele 12 luni */
  posts12m: number
  /** a depus deja notificarea la CNA */
  cnaNotified: boolean
}

export interface Moment {
  id: string
  title: string
  talentId: string
  format: MomentFormat
  /** cheie stabilă pentru eveniment/serie; exclusivitățile pe eveniment se leagă de ea */
  eventKey: string
  eventName: string
  city: string
  /** ISO yyyy-mm-dd */
  date: string
  baseFeeEur: number
  exclusivityPremiumEur: number
  slotsTotal: number
  slotsBooked: number
  /** drepturi confirmate în scris de talent/organizator */
  rightsAvailable: RightsTier[]
  /** drepturi cerute, dar încă neconfirmate */
  rightsPending: RightsTier[]
  /** vârsta minimă a publicului evenimentului/canalului (0 = general) */
  audienceMinAge: 0 | 16 | 18
  /** opțional: ce trimitem modulului media pentru teaser */
  teaser?: { trackId: string; segmentStartMs: number; segmentEndMs: number; hookText: string }
}

export interface ExclusivityLock {
  id: string
  category: Category
  holderBrand: string
  scope: 'event' | 'talent'
  /** eventKey dacă scope = 'event', talentId dacă scope = 'talent' */
  key: string
  /** ISO yyyy-mm-dd, inclusiv */
  from: string
  to: string
}

export interface Brief {
  brandName: string
  category: Category
  budgetEur: number
  /** ISO yyyy-mm-dd, inclusiv */
  dateFrom: string
  dateTo: string
  /** gol = orice oraș */
  city?: string
  /** produs doar pentru adulți (alcool etc.): cere public 18+ */
  adultOnlyProduct: boolean
  rights: RightsTier
  wantsExclusivity: boolean
  tone?: string
  notes?: string
}

export type Status =
  | 'ELIGIBLE'
  | 'UNAVAILABLE'
  | 'OUT_OF_RANGE'
  | 'BLOCKED_AGE'
  | 'REJECTED_EXCLUSIVITY'
  | 'UNCONFIRMED_RIGHTS'
  | 'OVER_BUDGET'

/** Ordinea de prioritate când pică mai multe reguli (prima din listă câștigă). */
export const STATUS_PRECEDENCE: Status[] = [
  'UNAVAILABLE',
  'OUT_OF_RANGE',
  'BLOCKED_AGE',
  'REJECTED_EXCLUSIVITY',
  'UNCONFIRMED_RIGHTS',
  'OVER_BUDGET',
]

export type RuleId = 'availability' | 'date' | 'city' | 'age' | 'exclusivity' | 'rights' | 'budget'

export interface Check {
  rule: RuleId
  pass: boolean
  /** text în română, afișat utilizatorului */
  message: string
}

export interface PriceBreakdown {
  baseEur: number
  rightsTier: RightsTier
  rightsMultiplier: number
  rightsEur: number
  exclusivityEur: number
  totalEur: number
}

export interface CnaInfo {
  /** talentul îndeplinește pragurile CNA 116/2026 (cu beneficiul economic dat de deal) */
  inScope: boolean
  notified: boolean
  /** marcarea publicității e obligatorie la orice conținut plătit */
  adLabelRequired: true
  message: string
}

export interface Evaluation {
  momentId: string
  status: Status
  checks: Check[]
  price: PriceBreakdown
  cna: CnaInfo
  /** > 0 doar dacă prețul depășește bugetul */
  overBudgetByEur: number
}

export type SuggestionKind = 'raise_budget' | 'lower_rights' | 'drop_exclusivity' | 'confirm_rights'

export interface Suggestion {
  momentId: string
  kind: SuggestionKind
  message: string
  /** pentru raise_budget: cu cât; pentru lower_rights/drop_exclusivity: cât se economisește */
  deltaEur?: number
  /** pentru lower_rights: nivelul propus */
  rightsTier?: RightsTier
}

export interface WindTunnelResult {
  evaluations: Evaluation[]
  eligibleCount: number
  globalStatus: 'CONFIRMED' | 'NONE_CONFIRMED'
  /** doar când nu e niciun moment eligibil: ce ar trebui schimbat */
  suggestions: Suggestion[]
}

/** Ce întoarce extragerea AI (sau cache-ul ei) pentru ecranul Brief. */
export interface BriefExtraction {
  brief: Brief
  /** de ce a extras AI-ul fiecare câmp, afișat lângă câmp */
  reasons: Partial<Record<keyof Brief, string>>
  /** 'cache' = AI indisponibil; UI-ul trebuie să spună asta */
  source: 'ai' | 'cache'
}

export interface DemoDataset {
  /** afișat permanent în UI */
  label: '[DATE DEMO FICTIVE]'
  talents: Talent[]
  moments: Moment[]
  locks: ExclusivityLock[]
}
