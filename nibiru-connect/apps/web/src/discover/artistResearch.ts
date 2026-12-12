import { artistEvidence, type ArtistCriterion } from './artistEvidence'
import { catalogDisplay } from './catalogDisplay'
import { secureUrl, type Evidence, type Partner } from './matchData'
import { pick, type Language, type Pair } from './model'
import { optionLabel } from './options'

export type ArtistResearchBrief = {
  requesterRole?: 'festival' | 'brand' | 'artist' | 'creator'
  targetRole?: string
  goal?: string
  intent?: string
  genre?: string
  artistType?: string
  city?: string
}
export type ArtistResearchReport = {
  facts: { text: string; evidence: Evidence }[]
  interpretation: string
  tradeOff: string
  checks: string[]
  coverage: 'catalog' | 'identity-only'
}
export type ArtistComparison = { summary: string; criteria: string[]; decisionCheck: string }
const decisionChecks: Record<ArtistCriterion, Pair> = {
  lineup: ['Cere același format de set, durata, riderul și tariful pentru data ta.', 'Ask each artist for the same set format, duration, rider and rate for your date.'],
  headliner: ['Cere fiecărui artist un exemplu verificabil de cap de afiș, plus capacitatea și producția acelui eveniment.', 'Ask each artist for a verifiable headline appearance, including venue capacity and production.'],
  campaign: ['Cere câte un proiect comparabil și aceleași livrabile, canale și drepturi de utilizare.', 'Ask for one comparable project and the same deliverables, channels and usage rights.'],
  ambassador: ['Cere un exemplu de ambasadoriat, apoi compară durata, exclusivitatea și livrabilele.', 'Ask for an ambassador case and compare the term, exclusivity and deliverables.'],
  collaboration: ['Cere câte un exemplu de piesă realizată împreună și compară contribuțiile și creditarea.', 'Ask for one example of a joint track and compare contributions and credits.'],
  soundtrack: ['Cere câte o piesă creditată pentru film, serial sau joc și confirmă cine poate acorda drepturile.', 'Ask each artist for a credited film, series or game track and confirm who can license it.'],
}

const canonical = (value?: string) => (value ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '')
  .replace(/[^a-z0-9]+/g, ' ').trim()
const locationKey = (city?: string) => ({ bucharest: 'bucuresti', cluj: 'cluj napoca' }[canonical(city)] ?? canonical(city))
const genreKey = (value?: string) => {
  const clean = canonical(value)
  if (clean === 'hiphop') return 'hip hop'
  if (clean === 'standup') return 'stand up'
  if (clean === 'electronic') return 'electronica'
  if (clean === 'folk') return 'folclor'
  return clean
}
const liveKeys: Readonly<Record<string, { key: string; names: string[] }>> = {
  'wd-Q12349': { key: 'artist-inna', names: ['inna'] },
  'wd-Q42907726': { key: 'artist-killa-fonic', names: ['killa fonic'] },
  'wd-Q1377109': { key: 'artist-delia', names: ['delia', 'delia matache'] },
  'wd-Q28589212': { key: 'artist-irina-rimes', names: ['irina rimes'] },
  'wd-Q669865': { key: 'artist-dj-project', names: ['dj project'] },
  'wd-Q5004286': { key: 'artist-byron', names: ['byron'] },
}
const noCurrentAgreement: Pair = [
  'Data, tariful și disponibilitatea se confirmă separat. Sursele nu măsoară publicul tău.',
  'Confirm date, fee and availability separately. These sources do not measure your audience.',
]

const intentCriteria: Readonly<Record<string, ArtistCriterion>> = {
  build_lineup: 'lineup', find_headliner: 'headliner', event_artists: 'lineup', artist_costage: 'lineup',
  brand_artist_ambassador: 'ambassador', creator_music_content: 'campaign',
  artist_feature: 'collaboration', creator_soundtrack: 'soundtrack',
}
function criterion(brief: ArtistResearchBrief): ArtistCriterion {
  if (brief.intent && Object.hasOwn(intentCriteria, brief.intent)) return intentCriteria[brief.intent]
  const intent = canonical(brief.intent)
  if (/(headliner|cap de afis)/.test(intent)) return 'headliner'
  if (/(ambassador|ambasador)/.test(intent)) return 'ambassador'
  if (/(soundtrack|coloana sonora)/.test(intent)) return 'soundtrack'
  if (/(lineup|line up|booking|book|event artist|slot|scena|spectacol)/.test(intent)) return 'lineup'
  if (/(campani|campaign|expunere|audien|promot|promov|content|continut)/.test(intent)) return 'campaign'
  if (/(collab|colab|feature|duet|studio|co creat)/.test(intent)) return 'collaboration'
  if (brief.requesterRole === 'festival') return 'lineup'
  if (brief.requesterRole === 'artist' || brief.requesterRole === 'creator') return 'collaboration'
  if (brief.requesterRole === 'brand') return 'campaign'
  const goal = canonical(brief.goal)
  return ['expunere', 'clienti noi', 'awareness', 'new customers'].includes(goal) ? 'campaign' : 'lineup'
}

function lookup(raw: Partner, brief: ArtistResearchBrief) {
  // A role chosen in the current brief, not an unrestricted surname match.
  if (brief.targetRole && brief.targetRole !== 'artist') return undefined
  if (raw.live) {
    if (!/^wd-Q[1-9]\d{0,11}$/.test(raw.id) || !raw.evidence.some(source =>
      source.url === 'https://www.wikidata.org/wiki/' + raw.id.slice(3))) return undefined
    const exact = liveKeys[raw.id]
    const profile = exact?.names.includes(canonical(raw.name)) ? artistEvidence[exact.key] : undefined
    // A public identity is not activity evidence. Be honest even for known
    // matches if the only record attached to this result is Wikidata.
    return (profile || brief.targetRole === 'artist') ? { profile: undefined, identity: true } : undefined
  }
  const key = raw.catalogKey ?? raw.id
  const prefixKey = ['byron', 'dj-project'].includes(key) ? 'artist-' + key : key
  const profile = Object.hasOwn(artistEvidence, prefixKey) ? artistEvidence[prefixKey] : undefined
  return profile || (brief.targetRole === 'artist' && key.startsWith('artist-')) ? { profile, identity: false } : undefined
}

function evidenceFacts(raw: Partner, lang: Language) {
  return catalogDisplay(raw, lang).evidence
    .filter(source => secureUrl(source.url) && source.title.trim() && source.detail.trim())
    .map(evidence => ({ text: evidence.detail, evidence }))
}

const isStage = (context: ArtistCriterion) => context === 'lineup' || context === 'headliner'
function audienceCheck(brief: ArtistResearchBrief, context: ArtistCriterion): Pair | undefined {
  const goal = canonical(brief.goal)
  const intent = canonical(brief.intent)
  if (/clienti noi|new customers|acquisition|convers|achizit/.test(goal + ' ' + intent)) return isStage(context) ? [
    'Pentru public nou, cere date agregate despre public și măsoară înscrierile sau biletele atribuite anunțului de lineup.',
    'To reach a new audience, ask for aggregate audience data and track sign-ups or ticket sales attributed to the line-up announcement.',
  ] : [
    'Pentru clienți noi, cere date agregate despre public și propune un link de campanie sau un cod măsurabil.',
    'To reach new customers, ask for aggregate audience data and propose a tracked campaign link or code.',
  ]
  if (/expunere|awareness|exposure|promovare/.test(goal)) return isStage(context) ? [
    'Compară date agregate din evenimente similare și alege cum măsori interesul pentru acest slot.',
    'Compare aggregate data from similar events and decide how to measure interest in this slot.',
  ] : [
    'Pentru expunere, stabilește unde rulează materialul, pentru cât timp și ce indicator se urmărește.',
    'For awareness, decide where the material runs, for how long and what you will measure.',
  ]
  if (/finant|funding|sponsor/.test(goal + ' ' + intent)) return [
    'Nu trata apariția ca finanțare. Separă cine plătește, costurile de producție și ce primește fiecare parte.',
    'A performance is not funding. Separate who pays, production costs and what each party receives.',
  ]
}

export function buildArtistResearch(raw: Partner, brief: ArtistResearchBrief, lang: Language): ArtistResearchReport | null {
  const entry = lookup(raw, brief)
  if (!entry) return null
  const facts = evidenceFacts(raw, lang)
  const { profile } = entry
  if (!profile || entry.identity || !facts.length) return {
    facts,
    coverage: 'identity-only',
    interpretation: pick(lang, [
      'Datele publice identifică profilul, dar nu avem suficiente dovezi despre un proiect comparabil cu brief-ul.',
      'The public data identifies the profile, but does not document a project comparable to your brief.',
    ]),
    tradeOff: pick(lang, [
      'Nu putem compara potrivirea, publicul sau costul doar din această sursă.',
      'We can’t compare fit, audience or cost from this source alone.',
    ]),
    checks: [pick(lang, noCurrentAgreement)],
  }
  if (profile.work) {
    const text = pick(lang, profile.work.summary)
    facts.push({ text, evidence: { url: profile.work.url, title: profile.work.title, detail: text } })
  }
  const context = criterion(brief)
  const genre = genreKey(brief.genre)
  const annotated = !genre || profile.genres.includes(genre)
  const matchesType = !brief.artistType || profile.artistType === brief.artistType
  const contextMatch = profile.workFor?.includes(context) && profile.workAngle
  const angle = contextMatch || profile.caseFor
  const defaultInterpretation: Pair = [
    `Merită luat în calcul pentru ${angle[0]}. Nu este o ofertă.`,
    `Worth considering for ${angle[1]}. This is not an offer.`,
  ]
  const notDocumented: Pair = [
    `Genul selectat (${brief.genre}) nu este documentat în acest profil. Nu putem deduce că artistul îl poate livra.`,
    `This profile does not document the selected genre (${optionLabel('en', brief.genre ?? '')}). We can’t infer that the artist can deliver it.`,
  ]
  const differentFormat: Pair = [
    'Formatul documentat diferă de tipul selectat. Verifică dacă această alternativă încape în brief.',
    'The documented format differs from the selected type. Check whether this alternative fits the brief.',
  ]
  const verification = audienceCheck(brief, context)
  const city = locationKey(brief.city)
  const local = city && profile.locations?.some(location => locationKey(location) === city)
  const locationNote: Pair | undefined = city ? local ? [
    'Există și un precedent anunțat în zona selectată. Asta nu arată unde se află artistul acum sau unde poate călători.',
    'There is also a published event precedent in the chosen area. It does not show where the artist is now or where they can travel.',
  ] : [
    'Sursele incluse nu documentează o apariție în zona selectată; cere informații despre deplasare și costuri.',
    'The included sources do not document an appearance in the chosen area. Ask about travel and costs.',
  ] : undefined
  const checks = [pick(lang, isStage(context) ? profile.bookingCheck : profile.collaborationCheck),
    ...(verification ? [pick(lang, verification)] : []), ...(locationNote ? [pick(lang, locationNote)] : []),
    pick(lang, noCurrentAgreement)]
  const tradeOff: Pair = !annotated ? notDocumented : !matchesType ? differentFormat : context === 'headliner' ? [
    'Un loc într-un program de festival nu confirmă rolul de cap de afiș. Cere exemple de headliner și compară capacitatea și producția.',
    'A festival line-up listing does not establish a headline slot. Ask for headline examples and compare capacity and production.',
  ] : context === 'ambassador' ? [
    'O apariție, un soundtrack sau un eveniment sponsorizat nu dovedesc un rol de ambasador. Cere exemple și clarifică exclusivitatea.',
    'An appearance, soundtrack or sponsor-supported event does not establish an ambassador role. Ask for examples and clarify exclusivity.',
  ] : context === 'soundtrack' && !contextMatch ? [
    'Sursele incluse nu documentează o coloană sonoră. Cere un exemplu și verifică cine deține drepturile.',
    'These sources do not document a soundtrack. Ask for an example and check who holds the rights.',
  ] : context === 'lineup'
    ? profile.stage === 'concert' ? [
      'Precedentul este de concert. Un slot de festival, timpul de schimbare și riderul trebuie confirmate separat.',
      'The source covers a concert. Confirm the festival slot, changeover time and tech rider separately.',
    ] : [
      'Programul și formatele anterioare nu confirmă formula sau capacitatea de producție pentru evenimentul tău.',
      'Previous listings and formats don’t confirm the line-up or production capacity for your event.',
    ]
    : contextMatch ? [
      'Proiectul public susține ideea. Livrabilele, canalele și drepturile pentru noua colaborare rămân neconfirmate.',
      'The published project supports the idea. Deliverables, channels and rights for a new collaboration remain unconfirmed.',
    ] : [
      'Precedentul scenic nu dovedește o campanie comercială sau capacitatea de a livra materialul nou.',
      'A stage precedent does not prove a commercial campaign or the ability to deliver new content.',
    ]
  return {
    facts, checks, coverage: 'catalog',
    interpretation: pick(lang, annotated && matchesType ? defaultInterpretation : [
      `Documentația susține ${profile.caseFor[0]}, nu o potrivire cu filtrul ales.`,
      `The documentation supports ${profile.caseFor[1]}, not a match for the selected filter.`,
    ]),
    tradeOff: pick(lang, tradeOff),
  }
}

export function compareArtistResearch(rows: Partner[], brief: ArtistResearchBrief, lang: Language): ArtistComparison | null {
  if (rows.length < 2) return null
  const context = criterion(brief)
  const assessed = rows.slice(0, 3).map(row => {
    const report = buildArtistResearch(row, brief, lang)
    const profile = report?.coverage === 'catalog' ? lookup(row, brief)?.profile : undefined
    return { row, report, profile }
  })
  // Comparisons only work for an all-artist shortlist. Do not rank unknown
  // identities under catalog precedents or equate silence with weak fit.
  if (assessed.some(candidate => !candidate.report)) return null
  const unknown = assessed.some(candidate => !candidate.profile)
  const genre = genreKey(brief.genre)
  const eligible = assessed.filter(({ profile }) => profile && (!genre || profile.genres.includes(genre)) &&
    (!brief.artistType || profile.artistType === brief.artistType))
  // Qualitative, scoped comparison. These precedence rules describe how
  // directly the available evidence addresses the filter/goal, not quality.
  const centred = eligible.filter(({ profile }) => {
    if (!profile) return false
    return context === 'lineup' ? brief.requesterRole === 'festival' ? profile.stage === 'festival' : profile.stage !== undefined
      : profile.workFor?.includes(context)
  })
  const city = locationKey(brief.city)
  const local = city && context === 'lineup' ? (centred.length ? centred : eligible).filter(({ profile }) =>
    profile?.locations?.some(location => locationKey(location) === city)) : []
  const supported = context === 'headliner' || context === 'ambassador' ? undefined
    : centred.length === 1 ? centred[0] : centred.length > 1 && local.length === 1 ? local[0] : undefined
  const criterionLabel: Pair = centred.length === 1 ? context === 'lineup' && brief.requesterRole === 'festival'
      ? ['un slot într-un program de festival', 'a slot in a festival programme']
      : ['formatul cerut de obiectiv', 'the format required by the goal']
      : ['zona aleasă', 'the selected location']
  const summary: Pair = unknown ? [
    'Nu avem dovezi comparabile pentru toate profilurile. Nu stabilim un câștigător.',
    'We do not have comparable evidence for every profile, so there is no winner.',
  ] : supported ? [
    `${supported.row.name} are un precedent documentat mai apropiat de ${criterionLabel[0]}. Comparăm dovezile, nu valoarea artistului.`,
    `${supported.row.name} has a documented example closer to ${criterionLabel[1]}. This compares the evidence, not the artists’ value.`,
  ] : !centred.length && ['soundtrack', 'collaboration', 'campaign'].includes(context) ? [
    'Sursele nu documentează formatul cerut de acest obiectiv. Nu alegem doar după gen.',
    'The sources do not document the format required by this goal. Genre alone does not determine the choice.',
  ] : eligible.length ? [
    'Sursele nu arată un câștigător clar. Alege după formatul dorit și verifică ce poate livra fiecare.',
    'The sources do not show a clear winner. Choose by format and confirm what each artist can deliver.',
  ] : [
    'Niciun profil nu are suficiente dovezi pentru filtrul ales. Ajustează brief-ul sau verifică repertoriul.',
    'No profile has sufficient evidence for the selected filter. Adjust the brief or check the repertoire.',
  ]
  return {
    summary: pick(lang, summary),
    decisionCheck: pick(lang, decisionChecks[context]),
    criteria: assessed.map(({ row, report }) => row.name + ': ' + (report?.interpretation ?? '')),
  }
}
