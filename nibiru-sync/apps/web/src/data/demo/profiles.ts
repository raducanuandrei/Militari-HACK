import { demoBrief, demoBriefExtraction, demoBriefText } from './brief'
import { demoDataset } from './dataset'
import type { BriefExtraction } from '../../engine/types'

export const roles = ['Brand', 'Artist', 'Festival'] as const
export type Role = (typeof roles)[number]

const artist: BriefExtraction = {
  source: 'cache',
  brief: {
    ...demoBrief,
    budgetEur: 3800,
    dateTo: '2027-03-20',
    rights: 'paid30',
    wantsExclusivity: false,
    tone: 'energic și natural',
    notes: 'Sampling la bar, fără intervenții în timpul setului.',
  },
  reasons: {
    brandName: '„colaborare cu Nordic Spark”',
    category: '„băuturi funcționale”',
    budgetEur: '„până la 3.800 €”',
    city: '„București”',
    dateFrom: '„20 martie 2027”',
    dateTo: 'O singură seară',
    rights: '„promovare plătită timp de 30 de zile”',
    wantsExclusivity: '„fără exclusivitate”',
    adultOnlyProduct: '„fără alcool”',
    tone: '„energic și natural”',
    notes: '„fără intervenții în timpul setului”',
  },
}
const festival: BriefExtraction = {
  source: 'cache',
  brief: {
    ...demoBrief,
    budgetEur: 6200,
    dateTo: '2027-03-21',
    rights: 'organic',
    tone: 'urban și participativ',
    notes: 'Activare la bar sau conținut video din festival.',
  },
  reasons: {
    brandName: '„sponsorul Nordic Spark”',
    category: '„băuturi funcționale”',
    budgetEur: '„6.200 € pe activare”',
    city: '„București”',
    dateFrom: '„20–21 martie 2027”',
    dateTo: '„20–21 martie 2027”',
    rights: '„doar publicare organică”',
    wantsExclusivity: '„exclusivitate pe categorie”',
    adultOnlyProduct: '„fără alcool”',
    tone: '„urban și participativ”',
    notes: '„activare la bar sau conținut video din festival”',
  },
}

export const profiles = {
  Brand: {
    name: demoBrief.brandName,
    step: 'Brief',
    title: 'Ce vrea brandul?',
    label: 'Brief-ul brandului',
    hint: 'Înlocuiește exemplul cu mesajul brandului.',
    description: 'Descrie campania, bugetul și publicul. Verifică apoi condițiile extrase din brief.',
    action: 'Citește brief-ul',
    next: 'Vezi momentele potrivite',
    partner: 'Brandul',
    terms: 'Condiții',
    notes: 'Restricții',
    compare: 'Momente pentru',
    text: demoBriefText,
    example: demoBriefExtraction,
  },
  Artist: {
    name: demoDataset.talents.find((t) => t.id === 't-vlad-noir')!.name,
    step: 'Ofertă',
    title: 'Ce colaborare vrei ca artist?',
    label: 'Oferta ta artistică',
    hint: 'Include numele partenerului, formatul, data, bugetul disponibil și drepturile pe care le oferi.',
    description: 'Descrie ce poți oferi pe scenă și ce condiții ai pentru folosirea imaginii tale.',
    action: 'Analizează oferta',
    next: 'Vezi momentele mele',
    partner: 'Partenerul dorit',
    terms: 'Condițiile artistului',
    notes: 'Format și limite artistice',
    compare: 'Momentele lui Vlad Noir pentru',
    example: artist,
    text: 'Sunt Vlad Noir și propun o colaborare cu Nordic Spark, brand de băuturi funcționale fără alcool. Pe 20 martie 2027 deschid seara la Nocturne Sessions în București. Propun sampling la bar, fără intervenții în timpul setului.\nPartenerul are până la 3.800 €. Accept promovare plătită timp de 30 de zile, fără exclusivitate. Tonul să fie energic și natural.',
  },
  Festival: {
    name: demoDataset.moments[0].eventName,
    step: 'Sponsori',
    title: 'Ce sponsorizare cauți pentru festival?',
    label: 'Planul de sponsorizare',
    hint: 'Include datele, publicul, zonele disponibile, sponsorul vizat și bugetul pe activare.',
    description: 'Prezintă festivalul și spațiile disponibile. Vezi ce activări poți propune sponsorului.',
    action: 'Analizează sponsorizarea',
    next: 'Vezi activările festivalului',
    partner: 'Sponsorul vizat',
    terms: 'Condiții de sponsorizare',
    notes: 'Zone și activări disponibile',
    compare: 'Nocturne Sessions ×',
    example: festival,
    text: 'Organizăm Nocturne Sessions în București, pe 20–21 martie 2027, pentru un public urban. Căutăm o colaborare cu sponsorul Nordic Spark, din categoria băuturi funcționale fără alcool.\nBugetul maxim este de 6.200 € pe activare. Propunem o activare la bar sau conținut video din festival, cu exclusivitate pe categorie și doar publicare organică. Tonul este urban și participativ.',
  },
}
export function rosterFor(role: Role) {
  if (role === 'Brand') return demoDataset
  return {
    ...demoDataset,
    moments: demoDataset.moments.filter((m) =>
      role === 'Artist' ? m.talentId === 't-vlad-noir' : m.eventKey === 'nocturne-sessions-2027-03',
    ),
  }
}
