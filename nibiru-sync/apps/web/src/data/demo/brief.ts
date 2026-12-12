import type { Brief, BriefExtraction } from '../../engine/types'

// [DATE DEMO FICTIVE] Brandul „Nordic Spark” este inventat.

export const demoBriefText = `Salut! Suntem Nordic Spark, o băutură funcțională fără alcool, și vrem o activare în nightlife-ul din București între 20 și 22 martie 2027.
Bugetul total e de maximum 5.000 €.
Ne interesează momente cu artiști sau creatori care se potrivesc unui public urban, cu un ton energic, dar nu agresiv.
Vrem exclusivitate pe categoria băuturilor funcționale la activarea respectivă.
Avem nevoie obligatoriu de drepturi de republicare plătită (paid ads) pe conținut timp de 90 de zile.`

export const demoBrief: Brief = {
  brandName: 'Nordic Spark',
  category: 'functional_beverage',
  budgetEur: 5000,
  dateFrom: '2027-03-20',
  dateTo: '2027-03-22',
  city: 'București',
  adultOnlyProduct: false,
  rights: 'paid90',
  wantsExclusivity: true,
  tone: 'energic, dar nu agresiv; public urban',
}

export const demoBriefExtraction: BriefExtraction = {
  brief: demoBrief,
  source: 'cache',
  reasons: {
    brandName: '„Suntem Nordic Spark”',
    category: '„o băutură funcțională”',
    budgetEur: '„Bugetul total e de maximum 5.000 €”',
    dateFrom: '„între 20 și 22 martie 2027”',
    dateTo: '„între 20 și 22 martie 2027”',
    city: '„nightlife-ul din București”',
    adultOnlyProduct: '„fără alcool”: nu cere public exclusiv 18+',
    rights: '„drepturi de republicare plătită (paid ads) … 90 de zile”',
    wantsExclusivity: '„Vrem exclusivitate pe categoria băuturilor funcționale”',
    tone: '„un ton energic, dar nu agresiv”',
  },
}
