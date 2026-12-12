import type { Discovery } from './discoveryModel'

// Reserves have not appeared in the carousel. Do not mark them as seen or
// start a second billable search until the first response has been used up.
export function shownProfiles(data: Discovery) {
  return [...(data.skipped ?? []), ...data.partners]
}

export function nextStep(data: Discovery) {
  if (data.reserve.length) return 'reserve'
  const shown = shownProfiles(data)
  if (data.exhausted || !shown.length || shown.length > 100) return 'filters'
  if (data.mode === 'live') return 'live'
  return data.mode === 'catalog' && data.hasMore ? 'catalog' : 'filters'
}

// Network responses must go through asDiscovery(raw, shownProfiles(data))
// first, so repeated names and IDs cannot re-enter this search.
export function advanceRound(data: Discovery, refill?: Discovery): Discovery {
  const step = nextStep(data)
  const skipped = shownProfiles(data)
  if (step === 'reserve' && !refill) {
    return { ...data, skipped, partners: data.reserve.slice(0, 5), reserve: data.reserve.slice(5) }
  }
  if (!refill || refill.mode !== step) throw new Error('Invalid continuation')
  return { ...refill, skipped, exhausted: !refill.partners.length }
}
