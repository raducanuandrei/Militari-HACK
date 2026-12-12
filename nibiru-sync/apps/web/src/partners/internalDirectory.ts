import { createContext, useContext } from 'react'
import type { Partner } from './discoveryModel'

export type Candidate = Partial<Pick<Partner, 'catalogKey' | 'id' | 'live'>>
export type Identity = { partnerId: string; name: string }
export type Booking = { feeCents: number | null; details: string; dates: Record<string, 'available' | 'busy'> }
export type Listing = Identity & { liveId: string | null; revision: string; updatedAt: string; booking: Booking }
export type Directory = { viewer: string; own: Identity[]; published: Listing[] }
export type Thread = Identity & {
  threadId: string; received: boolean; revision: string | null
  messages: { text: string; mine: boolean; sentAt: string }[]
}

export const Context = createContext<{
  data?: Directory | null; refresh: () => void; tick: number; onSend: () => void
}>({ data: null, refresh() {}, tick: 0, onSend() {} })

// Web research can return an id formed by slugging a name. Never use such
// an id for contact. Only exact catalog provenance or verified QIDs qualify.
export function listingFor(data: Directory | null | undefined, partner: Candidate) {
  return data?.published.find(item => partner.live
    ? item.liveId !== null && item.liveId === partner.id
    : Boolean(partner.catalogKey) && item.partnerId === partner.catalogKey && item.partnerId === partner.id)
}

export function useListing(partner: Candidate) {
  return listingFor(useContext(Context).data, partner)
}
