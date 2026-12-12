import { categories, goals, pick, type Language, type MemberRole, type Pair } from '../discover/model'

export const accountRoles = {
  brand: ['Brand', 'Brand'],
  artist: ['Artist', 'Artist'],
  creator: ['Creator', 'Creator'],
  festival: ['Festival', 'Festival'],
} satisfies Record<string, Pair>
export type AccountRole = keyof typeof accountRoles
type Target = MemberRole | 'festival'
type Goal = { role: AccountRole; label: Pair; target: Target; goal: string }

export const objectives = {
  campaign_creators: { role: 'brand', label: ['Caut creatori pentru o campanie', 'Find creators for a campaign'], target: 'creator', goal: goals[0][0] },
  event_artists: { role: 'brand', label: ['Caut artiști pentru un eveniment', 'Find artists for an event'], target: 'artist', goal: goals[3][0] },
  sponsor_festival: { role: 'brand', label: ['Vreau să sponsorizez un festival', 'Sponsor a festival'], target: 'festival', goal: goals[0][0] },
  play_festivals: { role: 'artist', label: ['Vreau să cânt la festivaluri', 'Play at festivals'], target: 'festival', goal: goals[3][0] },
  artist_brands: { role: 'artist', label: ['Caut colaborări cu branduri', 'Collaborate with brands'], target: 'brand', goal: goals[2][0] },
  paid_campaigns: { role: 'creator', label: ['Caut campanii plătite', 'Find paid campaigns'], target: 'brand', goal: goals[2][0] },
  content_partners: { role: 'creator', label: ['Caut parteneri pentru conținut', 'Find content partners'], target: 'creator', goal: goals[3][0] },
  find_sponsors: { role: 'festival', label: ['Caut sponsori', 'Find sponsors'], target: 'brand', goal: goals[2][0] },
  build_lineup: { role: 'festival', label: ['Caut artiști pentru lineup', 'Find artists for the lineup'], target: 'artist', goal: goals[3][0] },
  promote_festival: { role: 'festival', label: ['Caut creatori pentru promovare', 'Find creators to promote my festival'], target: 'creator', goal: goals[0][0] },
} satisfies Record<string, Goal>
export type Objective = keyof typeof objectives
export const objectiveKeys = Object.keys(objectives) as Objective[]
export type Preferences = { role: AccountRole; intent: Objective; category: string; city: string }
export type PreferenceData = { viewer: string; revision: string | null; preferences: Preferences | null }

export const targetLabels: Record<Target, Pair> = {
  brand: ['Branduri', 'Brands'], artist: ['Artiști', 'Artists'],
  creator: ['Creatori', 'Creators'], festival: ['Festivaluri', 'Festivals'],
}
export const destination = (preferences: Preferences): Pair => objectives[preferences.intent].target === 'festival'
  ? ['Descoperă → Catalog documentat', 'Discover → Documented catalog']
  : ['Descoperă → Potriviri', 'Discover → Matches']
export const categoryLabel = (lang: Language, category: string) => {
  const pair = categories.find(option => option[0] === category)
  return pair ? pick(lang, pair) : ''
}

const pendingKey = 'synq:pending-discovery'
export const cityLimit = 100

export function readPending(): Preferences | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null')
    if (!value || !objectiveKeys.includes(value.intent) || objectives[value.intent as Objective].role !== value.role
      || !(value.category === '' || categories.some(pair => pair[0] === value.category))
      || typeof value.city !== 'string' || value.city.length > cityLimit) return null
    return { role: value.role, intent: value.intent, category: value.category, city: value.city }
  } catch {
    return null
  }
}

export function storePending(value: Preferences | null) {
  try {
    if (value) sessionStorage.setItem(pendingKey, JSON.stringify(value))
    else sessionStorage.removeItem(pendingKey)
  } catch { /* Auth remains available if browser storage is disabled. */ }
}

export function messageStarter(lang: Language, preferences: Preferences | null, role: Target | undefined) {
  if (!preferences) return ''
  const target = objectives[preferences.intent].target
  if (target !== role) return ''
  if (preferences.intent === 'play_festivals') return pick(lang, [
    'Bună! Mi-ar plăcea să discutăm despre un concert la festivalul vostru.\n\nFormat live și durată: \nPerioade disponibile: \nOnorariu orientativ: \nLink către portofoliu: ',
    'Hi! I’d love to discuss performing at your festival.\n\nLive format and set length: \nAvailable dates: \nIndicative fee: \nPortfolio link: ',
  ])
  if (preferences.intent === 'sponsor_festival') return pick(lang, [
    'Bună! Aș vrea să discutăm despre o sponsorizare a festivalului vostru.\n\nBrand și obiectiv: \nBuget orientativ: \nVizibilitate și drepturi: ',
    'Hi! I’d like to discuss sponsoring your festival.\n\nBrand and objective: \nIndicative budget: \nVisibility and rights: ',
  ])
  if (preferences.intent === 'find_sponsors') return pick(lang, [
    'Bună! Caut un sponsor pentru festivalul nostru și mi-ar plăcea să discutăm despre un parteneriat.\n\nPublicul festivalului: \nOpțiuni de vizibilitate: \nDrepturi și exclusivitate: ',
    'Hi! I’m looking for a festival sponsor and would love to discuss a partnership.\n\nFestival audience: \nVisibility options: \nRights and exclusivity: ',
  ])
  if (preferences.intent === 'build_lineup' || preferences.intent === 'event_artists') return pick(lang, [
    'Bună! Mi-ar plăcea să discutăm despre un concert la evenimentul nostru.\n\nFormat live: \nPerioadă: \nOnorariu orientativ: ',
    'Hi! I’d love to discuss a live performance at our event.\n\nLive format: \nDates: \nIndicative fee: ',
  ])
  return pick(lang, [
    'Bună! Mi-ar plăcea să discutăm despre o colaborare.\n\nIdee: \nLivrabile: \nPerioadă: ',
    'Hi! I’d love to discuss a collaboration.\n\nIdea: \nDeliverables: \nDates: ',
  ])
}
