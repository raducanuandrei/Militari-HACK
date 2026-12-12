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
type Translate = (ro: string, en: string) => string

function proposals(p: Plan, t: Translate): Proposal[] {
  const b2b = p.goal === 'Clienți noi' && p.category === 'Business și tehnologie'
  const launch = p.category === 'Food & lifestyle'
  const sales = p.goal === 'Clienți noi'
  const retail = !p.onlineOnly && (launch || p.resource === 'Produse sau mostre')
  if (p.goal === 'Finanțare') return [{
    id: 'sponsor', title: t('Sponsor de zonă', 'Sponsored space'), target: 'brand', physical: true,
    action: t('Propune unui sponsor un spațiu de demonstrații cu programări prin cod QR.', 'Offer a sponsor a demo area with bookings via QR code.'),
    give: t('Spațiu și programări pentru echipa lui.', 'Space and appointments for their team.'), get: t('O contribuție financiară pentru amenajare.', 'Funding for the setup.'),
    why: t('Merită dacă ai deja spațiul și costuri mici de amenajare.', 'Works best if you already have the space and setup costs are low.'),
    risk: t('Exclusivitatea poate bloca alte parteneriate.', 'Exclusivity could rule out other partnerships.'),
    proof: t('Cere suma, exclusivitatea și costurile de montaj în scris.', 'Get the amount, exclusivity terms and setup costs in writing.'),
  }, {
    id: 'series', title: t('Serie sponsorizată', 'Sponsored series'), target: 'brand',
    action: t('Propune o rubrică editorială cu exemple de utilizare și o mențiune a sponsorului.', 'Pitch a recurring feature with practical examples and a sponsor mention.'),
    give: t('Distribuție și asociere cu subiectul.', 'Distribution and association with the topic.'), get: t('Finanțare pentru producție.', 'Production funding.'),
    why: t('Spre deosebire de stand, nu depinde de traficul fizic.', 'Unlike a booth, it does not depend on foot traffic.'),
    risk: t('Reviziile și drepturile de utilizare pot anula câștigul.', 'Revisions and usage rights can wipe out the profit.'),
    proof: t('Cere bugetul aprobat și limita de revizii înainte să rezervi producția.', 'Confirm the approved budget and revision limit before booking production.'),
  }]
  if (p.goal === 'Produse și servicii') return [{
    id: 'goods', title: t('Produse în natură', 'Products in kind'), target: 'brand', physical: true,
    action: t('Înlocuiește o comandă planificată cu produse furnizate de un partener.', 'Replace a planned purchase with products supplied by a partner.'),
    give: t('Vizibilitate la punctul de distribuție.', 'Visibility at the point of distribution.'), get: t('Produsele pe care le-ai fi cumpărat.', 'Products you would otherwise buy.'),
    why: t('Alege produse, nu servicii, când ai deja o comandă de înlocuit.', 'Choose products over services if you have an order to replace.'),
    risk: t('Transportul sau stocul nefolosit pot anula economia.', 'Shipping and unused stock can cancel out savings.'),
    proof: t('Compară oferta inițială cu livrarea garantată, inclusiv transport.', 'Compare the original quote with the guaranteed delivery, including shipping.'),
  }, {
    id: 'service', title: t('Serviciu la schimb', 'Service exchange'), target: 'brand',
    action: t('Negociază un serviciu de producție sau suport în locul unei facturi planificate.', 'Trade for production or support services you would otherwise pay for.'),
    give: t('O prezentare a proiectului pentru portofoliul furnizorului.', 'A case study for the supplier’s portfolio.'), get: t('Ore de lucru cu livrabile precise.', 'Working hours with defined deliverables.'),
    why: t('Preferabil produselor dacă echipa duce lipsă de timp sau expertiză.', 'A better fit than products if your team lacks time or expertise.'),
    risk: t('Lucrările excluse din acord pot fi facturate separat.', 'Work outside the agreement may cost extra.'),
    proof: t('Cere o listă de livrabile și compară cu devizul pentru aceeași lucrare.', 'Ask for a deliverables list and compare it with a quote for the same work.'),
  }]

  return [{
    id: 'distribution', title: b2b ? t('Recomandări între firme', 'Business referrals') : retail ? t('Distribuție în magazine', 'In-store distribution') : t('Promovare reciprocă', 'Cross-promotion'),
    target: 'brand', interest: b2b ? 'Antreprenoriat' : retail && launch ? 'Retail alimentar' : '',
    action: b2b ? t('Un partener complementar invită clienți interesați la o demonstrație comună cu programare.', 'A complementary partner invites interested clients to book a joint demo.')
      : retail ? t('Testează produsul într-un magazin cu un cod separat la casă.', 'Test the product in a store with a dedicated checkout code.')
      : t('Faceți schimb de recomandări în newslettere, cu linkuri distincte.', 'Recommend each other in newsletters using separate links.'),
    give: b2b ? t('O demonstrație pentru clienții partenerului.', 'A demo for the partner’s clients.') : retail ? t('Mostre și un motiv de vizită în magazin.', 'Samples and a reason to visit the store.') : t('O recomandare în canalul tău.', 'A recommendation on your channel.'),
    get: b2b ? t('Introduceri către companii care acceptă discuția.', 'Introductions to companies that agree to talk.') : retail ? t('Acces la cumpărători și date agregate.', 'Access to shoppers and aggregate data.') : t('Acces la abonați noi pentru tine.', 'Access to new subscribers.'),
    why: b2b ? t('Preferabil unei conferințe dacă partenerul cunoaște deja decidenții.', 'Better than a conference if the partner already knows the decision-makers.') : retail ? t('Poți măsura direct la casă, nu doar prin vizualizări.', 'Measure results at checkout, not just views.') : t('Mai simplu decât un eveniment dacă aveți deja canale proprii.', 'Simpler than an event if you both have channels of your own.'),
    risk: b2b ? t('Recomandările pot ajunge la persoane fără mandat de decizie.', 'Referrals may reach people without buying authority.') : retail ? t('Clienții existenți pot folosi și ei codul.', 'Existing customers may also use the code.') : t('Cele două comunități se pot suprapune.', 'The two audiences may overlap.'),
    proof: b2b ? t('Definiți compania eligibilă și cere o primă introducere cu acordul ei.', 'Agree on what makes a company eligible and request a first introduction with its consent.') : retail ? t('Confirmă ce distinge magazinul între cumpărători noi și recurenți.', 'Check how the store distinguishes new from returning buyers.') : t('Cere date agregate despre public și un exemplu de campanie similară.', 'Ask for aggregate audience data and an example of a similar campaign.'),
  }, {
    id: 'event', title: b2b ? t('Masă rotundă', 'Roundtable') : t('Activare la eveniment', 'Event activation'), physical: true,
    action: b2b ? t('Propune organizatorului o discuție între decidenți, cu intervale rezervate după sesiune.', 'Suggest a discussion for decision-makers with time slots reserved after the session.')
      : launch ? t('Testează o degustare la un eveniment local, cu un cod pentru prima comandă.', 'Run a tasting at a local event with a first-order code.')
      : t('Organizează o demonstrație la un eveniment local, cu înscriere prin QR.', 'Host a demo at a local event with QR sign-ups.'),
    give: b2b ? t('Expertiză și un subiect pentru agendă.', 'Expertise and a topic for the agenda.') : t('O activitate pentru participanții organizatorului.', 'An activity for attendees.'),
    get: b2b ? t('Întâlniri cu decidenți interesați.', 'Meetings with interested decision-makers.') : t('Interacțiuni directe și feedback.', 'Direct conversations and feedback.'),
    why: t('Mai potrivit decât un clip dacă oferta trebuie încercată sau explicată pe loc.', 'Better than a video if people need to try the offer or ask questions in person.'),
    risk: t('Traficul anunțat nu înseamnă public relevant la stand.', 'Expected attendance does not guarantee relevant visitors at your booth.'),
    proof: t('Cere organizatorului data, profilul participanților, locul disponibil și costul complet.', 'Ask the organiser for the date, audience profile, available space and total cost.'),
  }, {
    id: 'creator', title: b2b ? t('Studiu de caz video', 'Video case study') : t('Demonstrație cu un creator', 'Creator demo'), target: 'creator', interest: launch ? 'Gastronomie' : '',
    action: b2b ? t('Publică împreună un exemplu de lucru, cu link pentru o discuție de calificare.', 'Publish a joint case study with a link to book a screening call.')
      : t('Un creator arată produsul în uz, cu ', 'A creator shows the product in use with ') + (sales ? t('un cod unic de primă comandă.', 'a unique first-order code.') : t('un link către prezentare.', 'a link to the presentation.')),
    give: t('Acces pentru testare și un subiect pentru canal.', 'Trial access and a topic for their channel.'), get: t('O demonstrație în contextul publicului lui.', 'A demo tailored to the creator’s audience.'),
    why: t('Spre deosebire de o activare fizică, materialul poate fi revăzut.', 'Unlike an in-person event, the video can be watched again.'),
    risk: t('Publicul canalului poate fi din altă piață.', 'The audience might be in a different market.'),
    proof: t('Confirmă publicul din piața aleasă, tariful, termenul și drepturile de republicare.', 'Confirm audience in the target market, fee, deadline and reposting rights.'),
  }]
}

export function compareStrategies(p: Plan, t: Translate = ro => ro) {
  const sales = p.goal === 'Clienți noi' && p.category !== 'Business și tehnologie'
  const kpi = p.goal === 'Finanțare' ? t('Contribuția încasată minus costul livrabilelor', 'Funding received minus delivery costs')
    : p.goal === 'Produse și servicii' ? t('Cost evitat efectiv, după cheltuielile de activare', 'Actual savings after activation expenses')
    : p.goal === 'Expunere' ? t('Persoane distincte din publicul vizat care au văzut activarea', 'Unique people in the target audience who saw the activation')
    : sales ? t('Clienți noi care nu ar fi cumpărat fără activare', 'New customers who would not have bought without the activation') : t('Întâlniri ținute cu decidenți eligibili', 'Meetings held with qualified decision-makers')
  const routes: Strategy[] = proposals(p, t).map(route => {
    const constraint = p.onlineOnly && route.physical ? t('Necesită prezență fizică. Ai ales doar online.', 'Requires in-person attendance. You selected online only.')
      : p.resource === 'Buget' && parseEuroCents(p.budgetEur) === 0 ? t('Ai ales bani drept contribuție, dar plafonul este zero.', 'You selected a cash contribution but set a zero budget.')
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
