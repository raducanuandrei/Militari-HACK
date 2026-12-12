import { categories, goals, pick, type Language, type MemberRole, type Pair } from '../discover/model'

export const accountRoles = {
  brand: ['Brand', 'Brand'],
  artist: ['Artist', 'Artist'],
  creator: ['Creator', 'Creator'],
  festival: ['Festival', 'Festival'],
} satisfies Record<string, Pair>
export type AccountRole = keyof typeof accountRoles
export type Target = MemberRole | 'festival'
type Goal = { role: AccountRole; label: Pair; target: Target; goal: string }
export const targetKeys = Object.keys(accountRoles) as Target[]
const [awareness, customers, funding, work] = goals.map(([wire]) => wire)

// Keep stable intent keys for saved preferences. Display text is never persisted.
export const objectives = {
  brand_copromote: { role: 'brand', label: ['Campanie cu un alt brand', 'Co-market with another brand'], target: 'brand', goal: awareness },
  brand_cobuild: { role: 'brand', label: ['Lansare comună de produs', 'Co-launch a product'], target: 'brand', goal: work },
  event_artists: { role: 'brand', label: ['Caut artiști pentru un eveniment', 'Find artists for an event'], target: 'artist', goal: awareness },
  brand_artist_ambassador: { role: 'brand', label: ['Artist ambasador de brand', 'Find an artist ambassador'], target: 'artist', goal: awareness },
  campaign_creators: { role: 'brand', label: ['Caut creatori pentru o campanie', 'Find creators for a campaign'], target: 'creator', goal: awareness },
  creator_conversions: { role: 'brand', label: ['Vânzări sau înscrieri prin creatori', 'Drive sales or sign-ups with creators'], target: 'creator', goal: customers },
  sponsor_festival: { role: 'brand', label: ['Vreau să sponsorizez un festival', 'Sponsor a festival'], target: 'festival', goal: awareness },
  festival_activation: { role: 'brand', label: ['Activare de brand la festival', 'Run a brand activation at a festival'], target: 'festival', goal: customers },

  artist_brands: { role: 'artist', label: ['Caut colaborări cu branduri', 'Collaborate with brands'], target: 'brand', goal: funding },
  artist_ambassadorship: { role: 'artist', label: ['Ambasador pentru un brand', 'Become a brand ambassador'], target: 'brand', goal: awareness },
  artist_feature: { role: 'artist', label: ['Piesă împreună cu alt artist', 'Record a track with another artist'], target: 'artist', goal: work },
  artist_costage: { role: 'artist', label: ['Concert sau turneu împreună', 'Share a stage or tour'], target: 'artist', goal: awareness },
  artist_release_content: { role: 'artist', label: ['Conținut pentru lansarea unei piese', 'Create content for a music release'], target: 'creator', goal: awareness },
  artist_video: { role: 'artist', label: ['Videoclip sau sesiune live filmată', 'Make a music video or live session'], target: 'creator', goal: work },
  play_festivals: { role: 'artist', label: ['Vreau să cânt la festivaluri', 'Play at festivals'], target: 'festival', goal: work },
  artist_new_markets: { role: 'artist', label: ['Public nou la festivaluri', 'Reach new audiences at festivals'], target: 'festival', goal: awareness },

  paid_campaigns: { role: 'creator', label: ['Caut campanii plătite', 'Find paid campaigns'], target: 'brand', goal: funding },
  creator_affiliate: { role: 'creator', label: ['Programe de afiliere sau produse', 'Find affiliate or product partnerships'], target: 'brand', goal: customers },
  creator_music_content: { role: 'creator', label: ['Interviu sau conținut cu un artist', 'Make an interview or feature an artist'], target: 'artist', goal: awareness },
  creator_soundtrack: { role: 'creator', label: ['Muzică originală pentru un proiect', 'Commission original music'], target: 'artist', goal: work },
  content_partners: { role: 'creator', label: ['Caut parteneri pentru conținut', 'Find content partners'], target: 'creator', goal: work },
  creator_copromote: { role: 'creator', label: ['Promovare reciprocă și public nou', 'Cross-promote and reach new audiences'], target: 'creator', goal: awareness },
  creator_festival_coverage: { role: 'creator', label: ['Conținut din culisele festivalului', 'Cover a festival behind the scenes'], target: 'festival', goal: work },
  creator_festival_booking: { role: 'creator', label: ['Rol de gazdă sau moderator', 'Host or moderate at a festival'], target: 'festival', goal: funding },

  find_sponsors: { role: 'festival', label: ['Caut sponsori', 'Find sponsors'], target: 'brand', goal: funding },
  festival_brand_activation: { role: 'festival', label: ['Activări pentru participanți', 'Bring brand activations to attendees'], target: 'brand', goal: work },
  build_lineup: { role: 'festival', label: ['Caut artiști pentru lineup', 'Find artists for the lineup'], target: 'artist', goal: awareness },
  find_headliner: { role: 'festival', label: ['Headliner pentru public și bilete', 'Find a headliner to draw ticket buyers'], target: 'artist', goal: customers },
  promote_festival: { role: 'festival', label: ['Caut creatori pentru promovare', 'Find creators to promote my festival'], target: 'creator', goal: awareness },
  sell_festival_tickets: { role: 'festival', label: ['Vânzări de bilete prin creatori', 'Sell tickets through creators'], target: 'creator', goal: customers },
  festival_coproduce: { role: 'festival', label: ['Producție comună cu alt festival', 'Co-produce with another festival'], target: 'festival', goal: work },
  festival_exchange: { role: 'festival', label: ['Schimb de artiști și de audiențe', 'Exchange artists and reach new audiences'], target: 'festival', goal: awareness },
} satisfies Record<string, Goal>
export type Objective = keyof typeof objectives
export const objectiveKeys = Object.keys(objectives) as Objective[]
export const objectivesFor = (role: AccountRole, target: Target) =>
  objectiveKeys.filter(key => objectives[key].role === role && objectives[key].target === target)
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
