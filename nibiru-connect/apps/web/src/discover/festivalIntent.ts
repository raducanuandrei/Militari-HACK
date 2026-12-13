import { objectives, type Objective } from '../personalization/model'
import type { Pair } from './model'

type FestivalObjective = { [K in Objective]: (typeof objectives)[K]['target'] extends 'festival' ? K : never }[Objective]
export type FestivalIntent = FestivalObjective | 'catalog_visibility' | 'catalog_production'
const question: Record<FestivalIntent, Pair> = {
  sponsor_festival: ['Ce drepturi, exclusivitate și livrabile include pachetul de sponsorizare?', 'What rights, exclusivity and deliverables are in the sponsorship package?'],
  festival_activation: ['Ce amplasamente, canale și măsurători există pentru o activare la fața locului?', 'What locations, channels and measurements are available for an on-site activation?'],
  play_festivals: ['Ce slot, durată și condiții tehnice se potrivesc setului tău?', 'Which slot, set length and technical setup would fit your performance?'],
  artist_new_markets: ['Ce date agregate despre public pot arăta dacă ajungi la oameni noi?', 'What aggregate audience data could tell you if this reaches new listeners?'],
  creator_festival_coverage: ['Poți filma în culise și cine aprobă materialele înainte de publicare?', 'Can you film backstage, and who approves footage before publication?'],
  creator_festival_booking: ['Ce sesiuni au nevoie de gazdă și ce format, limbă și repetiții cer?', 'Which sessions need a host, and what format, language and rehearsal do they require?'],
  festival_coproduce: ['Cum se împart costurile, responsabilitățile și drepturile de producție?', 'How would production costs, responsibilities and rights be shared?'],
  festival_exchange: ['Ce artiști, sloturi și canale de promovare poate oferi fiecare festival?', 'Which artists, slots and promotional channels can each festival commit?'],
  catalog_visibility: ['Care sunt canalele de promovare și cum se măsoară expunerea?', 'Which promotional channels are available, and how is visibility measured?'],
  catalog_production: ['Ce format, resurse de producție și calendar ar trebui confirmate?', 'Which format, production resources and dates would need confirmation?'],
}
export function asFestivalIntent(intent: Objective | '' | undefined): FestivalObjective | undefined {
  return intent && objectives[intent].target === 'festival' ? intent as FestivalObjective : undefined
}
export function festivalContext(intent: FestivalIntent): { label: Pair; check: Pair } {
  const label: Pair = intent === 'catalog_visibility' ? ['Vizibilitate la festival', 'Visibility at a festival']
    : intent === 'catalog_production' ? ['Program sau producție', 'Programme or production'] : objectives[intent].label
  return { label, check: question[intent] }
}
