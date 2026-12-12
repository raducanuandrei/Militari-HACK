import { formatEur, RIGHTS_LABEL } from './pricing'
import { CATEGORY_LABEL, FORMAT_LABEL, formatDate } from './labels'
import type { Brief, Evaluation, Moment, Talent } from './types'

/** Contractul cu „Nibiru Sync · Brand View” (Lovable). Nu schimba numele câmpurilor. */
export interface Proposal {
  label: '[DATE DEMO FICTIVE]'
  createdAt: string
  brand: { name: string; category: string }
  moment: { title: string; talent: string; eventName: string; city: string; date: string; format: string }
  price: {
    baseEur: number
    rightsTier: Brief['rights']
    rightsLabel: string
    rightsEur: number
    exclusivityEur: number
    totalEur: number
  }
  exclusivity: { enabled: boolean; category: string }
  disclosure: { adLabel: 'Publicitate'; cnaInScope: boolean; cnaNotified: boolean; cnaMessage: string }
  sections: { title: string; body: string }[]
  teaser: { status: 'ready' | 'spec' | 'none'; mp4Url?: string; hookText: string; durationSec: number }
}

const RIGHTS_DAYS: Record<Brief['rights'], string> = {
  organic: 'fără promovare plătită',
  paid30: '30 de zile',
  paid90: '90 de zile',
  perpetual: 'fără limită de timp',
}

/** Ciornă deterministă. AI-ul (backend) o poate rescrie, dar nu schimbă cifrele sau starea. */
export function buildProposal(brief: Brief, moment: Moment, ev: Evaluation, talent: Talent | undefined): Proposal {
  const category = CATEGORY_LABEL[brief.category]
  const talentName = talent?.name ?? 'talent'
  const when = formatDate(moment.date)
  const sections = [
    {
      title: 'Rezumat',
      body: `Propunem pentru ${brief.brandName} momentul „${moment.title}” cu ${talentName}, la ${moment.eventName} (${moment.city}, ${when}). Formatul e ${FORMAT_LABEL[moment.format].toLowerCase()}, potrivit pentru un ton ${brief.tone ?? 'adaptat publicului'}.`,
    },
    {
      title: 'Exclusivitate',
      body: brief.wantsExclusivity
        ? `${brief.brandName} este singurul brand din categoria „${category}” prezent la acest moment. Verificat la ${new Date().toLocaleDateString('ro-RO')}: categoria e liberă.`
        : 'Fără exclusivitate de categorie. Alte branduri pot fi prezente la eveniment.',
    },
    {
      title: 'Drepturi de utilizare',
      body: `Conținutul poate fi folosit organic pe canalele brandului${brief.rights === 'organic' ? '' : ` și în promovare plătită (paid ads) timp de ${RIGHTS_DAYS[brief.rights]} de la publicare`}. Drepturile sunt confirmate în scris de talent și organizator.`,
    },
    {
      title: 'Marcare și conformitate',
      body: `Tot conținutul se marchează „Publicitate”. ${ev.cna.message}`,
    },
    {
      title: 'Livrabile și dovezi',
      body: 'Livrabilele: momentul la eveniment, un clip 9:16 pentru social media și fotografii din activare. Ca dovezi de livrare: linkurile postărilor, capturi cu marcarea „Publicitate” și raportul de prezență.',
    },
  ]
  return {
    label: '[DATE DEMO FICTIVE]',
    createdAt: new Date().toISOString(),
    brand: { name: brief.brandName, category },
    moment: {
      title: moment.title,
      talent: talentName,
      eventName: moment.eventName,
      city: moment.city,
      date: moment.date,
      format: FORMAT_LABEL[moment.format],
    },
    price: {
      baseEur: ev.price.baseEur,
      rightsTier: ev.price.rightsTier,
      rightsLabel: RIGHTS_LABEL[ev.price.rightsTier],
      rightsEur: ev.price.rightsEur,
      exclusivityEur: ev.price.exclusivityEur,
      totalEur: ev.price.totalEur,
    },
    exclusivity: { enabled: brief.wantsExclusivity, category },
    disclosure: {
      adLabel: 'Publicitate',
      cnaInScope: ev.cna.inScope,
      cnaNotified: ev.cna.notified,
      cnaMessage: ev.cna.message,
    },
    sections: brief.notes?.trim() ? [...sections,{title:'Condiții suplimentare',body:brief.notes}] : sections,
    teaser: moment.teaser
      ? {
          status: 'spec',
          hookText: moment.teaser.hookText,
          durationSec: Math.round((moment.teaser.segmentEndMs - moment.teaser.segmentStartMs) / 1000),
        }
      : { status: 'none', hookText: '', durationSec: 0 },
  }
}

export function proposalToMarkdown(p: Proposal): string {
  const lines = [
    `# Propunere: ${p.brand.name} × ${p.moment.talent}`,
    `_${p.label}_`,
    '',
    `**Moment:** ${p.moment.title} · ${p.moment.eventName}, ${p.moment.city}, ${formatDate(p.moment.date)}`,
    '',
    '| Preț | Sumă |',
    '|---|---|',
    `| Tarif de bază | ${formatEur(p.price.baseEur)} |`,
    `| Drepturi (${p.price.rightsLabel}) | ${formatEur(p.price.rightsEur)} |`,
    `| Exclusivitate | ${formatEur(p.price.exclusivityEur)} |`,
    `| **Total** | **${formatEur(p.price.totalEur)}** |`,
    '',
    ...p.sections.flatMap((s) => [`## ${s.title}`, s.body, '']),
    '_Nimic din această propunere nu a fost trimis automat._',
  ]
  return lines.join('\n')
}
