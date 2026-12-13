import { acceptedSnapshot, validTerms, type DealState } from './memberDeals'
import type { DraftInput } from './contractDraft.mjs'

export function acceptedContract(deal: DealState, viewer: string, threadId: string): DraftInput | null {
  if (!viewer || !threadId || deal.viewer !== viewer || deal.threadId !== threadId || !deal.dossierId ||
      !Number.isSafeInteger(deal.acceptedVersion) || (deal.acceptedVersion ?? 0) < 1 ||
      deal.versions.filter(version => version.version === deal.acceptedVersion).length !== 1) return null
  const accepted = acceptedSnapshot(deal)
  if (!accepted || !Number.isSafeInteger(accepted.terms.feeCents) || accepted.terms.feeCents < 0 ||
      !validTerms({...accepted.terms, fee: (accepted.terms.feeCents / 100).toFixed(2)})) return null
  return {dossierId:deal.dossierId,threadId,acceptedVersion:accepted.version,
    versions:[{version:accepted.version,terms:accepted.terms}]}
}
