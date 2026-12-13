export type ContractKind = 'brand-brand' | 'brand-creator' | 'brand-festival' | 'brand-artist' | 'artist-festival'
export type AdminParty = { name?: string; address?: string; registration?: string; representative?: string; payment?: string }
export type Admin = { a?: AdminParty; b?: AdminParty; number?: string; issued?: string }
export type DraftInput = {
  dossierId: string; threadId: string; acceptedVersion: number;
  versions: { version: number; terms: { service: string; deadline: string; deliverables: string; feeCents: number; rights: string; exclusivity: string } }[];
}
export type Draft = { title:string; version:string; number:string; issued:string; sections:string[][] }
export const types: Record<ContractKind, { title:string; roles:string[]; check:string[] }>
export function makeDraft(deal:DraftInput, type:ContractKind, admin?:Admin):Draft
