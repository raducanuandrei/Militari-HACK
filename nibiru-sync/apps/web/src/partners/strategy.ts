import { blankBrief, briefPayload, categories, goals, interestsByKind, type Brief, type LiveMarket } from './discoveryModel'
import { parseEuroCents } from './economics'

export const windows = ['7 zile', '30 de zile', '90 de zile']
export const resources = ['Produse sau mostre', 'Spațiu la eveniment', 'Promovare', 'Expertiză sau conținut', 'Buget', 'Încă nu știu']
export type Plan = Pick<Brief, 'goal' | 'category' | 'audience' | 'city' | 'contribution' | 'budgetEur'> & {
  market: LiveMarket
  horizon: string
  resource: string
  onlineOnly: boolean
}

export function initialPlan(brief: Brief, market: LiveMarket): Plan {
  return {
    goal: goals.includes(brief.goal) ? brief.goal : goals[0],
    category: categories.includes(brief.category) ? brief.category : categories[0],
    market, audience: brief.audience, city: brief.city, contribution: brief.contribution,
    budgetEur: brief.budgetEur, horizon: windows[1], resource: resources[5], onlineOnly: brief.city.trim().toLowerCase() === 'online',
  }
}

type Proposal = {
  id: 'distribution' | 'event' | 'creator' | 'sponsor' | 'series' | 'goods' | 'service'
  title: string
  action: string
  give: string
  get: string
  why: string
  risk: string
  proof: string
  target?: 'brand' | 'creator'
  interest?: string
  physical?: boolean
}

export type Strategy = Proposal & { constraint: string; catalogue: boolean }

// A target is a direction for public precedent lookup only. In particular,
// a co-promotion is not a request for the partner to pay sponsorship fees.
function proposals(p: Plan): Proposal[] {
  const b2b = p.goal === 'Clienți noi' && p.category === 'Business și tehnologie'
  const launch = p.category === 'Food & lifestyle'
  const sales = p.goal === 'Clienți noi'
  const retail = !p.onlineOnly && (launch || p.resource === 'Produse sau mostre')
  if (p.goal === 'Finanțare') return [{
    id: 'sponsor', title: 'Sponsor de zonă', target: 'brand', physical: true,
    action: 'Propune unui sponsor un spațiu de demonstrații cu programări prin cod QR.',
    give: 'Spațiu și programări pentru echipa lui.', get: 'O contribuție financiară pentru amenajare.',
    why: 'Merită dacă ai deja spațiul și costuri mici de amenajare.',
    risk: 'Exclusivitatea poate bloca alte parteneriate.',
    proof: 'Cere suma, exclusivitatea și costurile de montaj în scris.',
  }, {
    id: 'series', title: 'Serie sponsorizată', target: 'brand',
    action: 'Propune o rubrică editorială cu exemple de utilizare și o mențiune a sponsorului.',
    give: 'Distribuție și asociere cu subiectul.', get: 'Finanțare pentru producție.',
    why: 'Spre deosebire de stand, nu depinde de traficul fizic.',
    risk: 'Reviziile și drepturile de utilizare pot anula câștigul.',
    proof: 'Cere bugetul aprobat și limita de revizii înainte să rezervi producția.',
  }]
  if (p.goal === 'Produse și servicii') return [{
    id: 'goods', title: 'Produse în natură', target: 'brand', physical: true,
    action: 'Înlocuiește o comandă planificată cu produse furnizate de un partener.',
    give: 'Vizibilitate la punctul de distribuție.', get: 'Produsele pe care le-ai fi cumpărat.',
    why: 'Alege produse, nu servicii, când ai deja o comandă de înlocuit.',
    risk: 'Transportul sau stocul nefolosit pot anula economia.',
    proof: 'Compară oferta inițială cu livrarea garantată, inclusiv transport.',
  }, {
    id: 'service', title: 'Serviciu la schimb', target: 'brand',
    action: 'Negociază un serviciu de producție sau suport în locul unei facturi planificate.',
    give: 'O prezentare a proiectului pentru portofoliul furnizorului.', get: 'Ore de lucru cu livrabile precise.',
    why: 'Preferabil produselor dacă echipa duce lipsă de timp sau expertiză.',
    risk: 'Lucrările excluse din acord pot fi facturate separat.',
    proof: 'Cere o listă de livrabile și compară cu devizul pentru aceeași lucrare.',
  }]

  return [{
    id: 'distribution', title: b2b ? 'Recomandări între firme' : retail ? 'Distribuție în magazine' : 'Promovare reciprocă',
    target: 'brand', interest: b2b ? 'Antreprenoriat' : retail && launch ? 'Retail alimentar' : '',
    action: b2b ? 'Un partener complementar invită clienți interesați la o demonstrație comună cu programare.'
      : retail ? 'Testează produsul într-un magazin cu un cod separat la casă.'
      : 'Faceți schimb de recomandări în newslettere, cu linkuri distincte.',
    give: b2b ? 'O demonstrație pentru clienții partenerului.' : retail ? 'Mostre și un motiv de vizită în magazin.' : 'O recomandare în canalul tău.',
    get: b2b ? 'Introduceri către companii care acceptă discuția.' : retail ? 'Acces la cumpărători și date agregate.' : 'Acces la abonați noi pentru tine.',
    why: b2b ? 'Preferabil unei conferințe dacă partenerul cunoaște deja decidenții.' : retail ? 'Poți măsura direct la casă, nu doar prin vizualizări.' : 'Mai simplu decât un eveniment dacă aveți deja canale proprii.',
    risk: b2b ? 'Recomandările pot ajunge la persoane fără mandat de decizie.' : retail ? 'Clienții existenți pot folosi și ei codul.' : 'Cele două comunități se pot suprapune.',
    proof: b2b ? 'Definiți compania eligibilă și cere o primă introducere cu acordul ei.' : retail ? 'Confirmă ce distinge magazinul între cumpărători noi și recurenți.' : 'Cere date agregate despre public și un exemplu de campanie similară.',
  }, {
    id: 'event', title: b2b ? 'Masă rotundă' : 'Activare la eveniment', physical: true,
    action: b2b ? 'Propune organizatorului o discuție între decidenți, cu intervale rezervate după sesiune.'
      : launch ? 'Testează o degustare la un eveniment local, cu un cod pentru prima comandă.'
      : 'Organizează o demonstrație la un eveniment local, cu înscriere prin QR.',
    give: b2b ? 'Expertiză și un subiect pentru agendă.' : 'O activitate pentru participanții organizatorului.',
    get: b2b ? 'Întâlniri cu decidenți interesați.' : 'Interacțiuni directe și feedback.',
    why: 'Mai potrivit decât un clip dacă oferta trebuie încercată sau explicată pe loc.',
    risk: 'Traficul anunțat nu înseamnă public relevant la stand.',
    proof: 'Cere organizatorului data, profilul participanților, locul disponibil și costul complet.',
  }, {
    id: 'creator', title: b2b ? 'Studiu de caz video' : 'Demonstrație cu un creator', target: 'creator', interest: launch ? 'Gastronomie' : '',
    action: b2b ? 'Publică împreună un exemplu de lucru, cu link pentru o discuție de calificare.'
      : 'Un creator arată produsul în uz, cu ' + (sales ? 'un cod unic de primă comandă.' : 'un link către prezentare.'),
    give: 'Acces pentru testare și un subiect pentru canal.', get: 'O demonstrație în contextul publicului lui.',
    why: 'Spre deosebire de o activare fizică, materialul poate fi revăzut.',
    risk: 'Publicul canalului poate fi din altă piață.',
    proof: 'Confirmă publicul din piața aleasă, tariful, termenul și drepturile de republicare.',
  }]
}

export function compareStrategies(p: Plan) {
  const sales = p.goal === 'Clienți noi' && p.category !== 'Business și tehnologie'
  const kpi = p.goal === 'Finanțare' ? 'Contribuția încasată minus costul livrabilelor'
    : p.goal === 'Produse și servicii' ? 'Cost evitat efectiv, după cheltuielile de activare'
    : p.goal === 'Expunere' ? 'Persoane distincte din publicul vizat care au văzut activarea'
    : sales ? 'Clienți noi care nu ar fi cumpărat fără activare' : 'Întâlniri ținute cu decidenți eligibili'
  const routes: Strategy[] = proposals(p).map(route => {
    const constraint = p.onlineOnly && route.physical ? 'Necesită prezență fizică. Ai ales doar online.'
      : p.resource === 'Buget' && parseEuroCents(p.budgetEur) === 0 ? 'Ai ales bani drept contribuție, dar plafonul este zero.'
      : ''
    return { ...route, constraint, catalogue: !constraint && !!route.target && p.market === 'RO' }
  })
  // Ineligible options remain visible for comparison, never as the starting card.
  routes.sort((a, b) => Number(!!a.constraint) - Number(!!b.constraint))
  return { kpi, routes, sales }
}

export function catalogCriteria(p: Plan, route: Strategy, interest: string) {
  if (!route.catalogue || !route.target || p.market !== 'RO' || !categories.includes(p.category) || !goals.includes(p.goal)
    || (interest && !interestsByKind[route.target].includes(interest))) return null
  return { ...briefPayload({
    ...blankBrief, category: p.category, goal: p.goal, targetKind: route.target, genres: interest ? [interest] : [],
  }), webResearch: false as const }
}

// A spending ceiling is neither a quote nor the complete cost of an activation.
export function breakEven(cost: string, margin: string) {
  const cents = parseEuroCents(cost)
  const contribution = parseEuroCents(margin)
  if (cents === null || contribution === null || !contribution) return null
  return Math.ceil(cents / contribution)
}
