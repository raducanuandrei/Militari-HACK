import { catalogEnglish } from './catalogEnglish'
import { normalize, pick, type Language, type MemberRole, type Pair } from './model'
import type { Partner } from './matchData'
import { objectives, type AccountRole, type Objective } from '../personalization/model'

export type MatchFilters = {
  role: MemberRole; goal: string; category: string; genre: string
  requesterRole?: AccountRole; intent?: Objective
}

// A short description of the existing first-party precedent, an idea (never
// attributed to the partner) and one constraint specific to that idea.
// Link by the reviewed source title, not a fuzzy match on a person's name.
type Angle = { id: string; fact: Pair; idea: Pair; check: Pair }
const angles = new Map<string, Angle>([
  ['Carrefour România — experiențe Act for Good', {
    id: 'brand-carrefour-romania',
    fact: ['Act for Good a inclus ateliere culinare.', 'Act for Good featured cooking workshops.'],
    idea: ['o degustare cu producători locali și un vot pentru rețeta preferată', 'a tasting with local producers and a vote for the favourite recipe'],
    check: ['Pot participa și cei care nu sunt în programul de loialitate?', 'Can people outside the loyalty programme take part?'],
  }],
  ['Mega Image × Jazz in the Park', {
    id: 'brand-mega-image',
    fact: ['Mega Image a combinat invitațiile la Jazz in the Park cu o experiență culinară.', 'Mega Image paired Jazz in the Park invitations with a cooking experience.'],
    idea: ['un atelier de gătit cu locuri rezervate prin invitații', 'a cooking class with seats reserved by invitation'],
    check: ['Câte locuri pot fi rezervate prin fiecare partener?', 'How many seats could each partner reserve?'],
  }],
  ['Lidl × Electric Castle — activare culinară', {
    id: 'brand-lidl-romania',
    fact: ['Lidl a amenajat spații de gătit la Electric Castle.', 'Lidl set up cooking stations at Electric Castle.'],
    idea: ['un meniu comun pe care publicul îl poate gusta și recrea acasă', 'a shared menu to sample and recreate at home'],
    check: ['Cine asigură ingredientele și câte porții se pot servi pe oră?', 'Who supplies the ingredients and how many servings can the team prepare per hour?'],
  }],
  ['Decathlon × Bucharest International Half Marathon', {
    id: 'brand-decathlon',
    fact: ['Decathlon a fost partener principal la semimaratonul din București.', 'Decathlon was a main partner of the Bucharest half marathon.'],
    idea: ['un traseu scurt pe care alergătorii pot proba echipamentul', 'a short course where runners can try out gear'],
    check: ['Ce mărimi și câte seturi de probă ar fi disponibile?', 'Which sizes and how many trial kits could be made available?'],
  }],
  ['SportGuru × YOLO Events', {
    id: 'brand-sportguru',
    fact: ['SportGuru a oferit clienților acces la curse YOLO Events.', 'SportGuru offered customers entry to YOLO Events races.'],
    idea: ['un cod de înscriere la cursă asociat unui beneficiu pentru echipament', 'a race entry code paired with a gear discount'],
    check: ['Ce curse intră în ofertă și când expiră codul?', 'Which races would qualify and when would the code expire?'],
  }],
  ['Wizz Air — evenimente de alergare', {
    id: 'brand-wizz-air',
    fact: ['Wizz Air menționează Cluj-Napoca între orașele cu evenimente proprii de alergare.', 'Wizz Air lists Cluj-Napoca among its running event cities.'],
    idea: ['un pachet de călătorie pentru participanții din alte orașe', 'a travel package for out-of-town participants'],
    check: ['Ce rute s-ar potrivi cu programul participanților?', 'Which routes would fit the participants’ schedule?'],
  }],
  ['AQUA Carpatica — partener de hidratare', {
    id: 'brand-aqua-carpatica',
    fact: ['AQUA Carpatica a susținut hidratarea la One World România.', 'AQUA Carpatica provided hydration at One World România.'],
    idea: ['un punct de hidratare unde publicul își poate reumple sticlele', 'a refill point for reusable bottles'],
    check: ['Cine asigură apa și reaprovizionarea la orele de vârf?', 'Who could supply the water and handle refills at peak times?'],
  }],
  ['BT — activări de festival și sport', {
    id: 'brand-banca-transilvania',
    fact: ['BT a amenajat un teren de baschet la Beach, Please!', 'BT featured a basketball court at Beach, Please!'],
    idea: ['un concurs de aruncări la coș cu înscriere pe echipe', 'a team basketball shootout'],
    check: ['Ce spațiu și personal ar necesita terenul?', 'What space and staffing would the court need?'],
  }],
  ['Visa × UNTOLD', {
    id: 'brand-visa',
    fact: ['Visa a fost partener de plăți la UNTOLD.', 'Visa was a payments partner at UNTOLD.'],
    idea: ['un beneficiu la prima plată fără numerar', 'a perk for the first cashless purchase'],
    check: ['Există deja exclusivitate pe plăți?', 'Does another provider hold exclusive payment rights?'],
  }],
  ['Orange × Samsung — demonstrație la UNTOLD', {
    id: 'brand-orange-romania',
    fact: ['Orange și Samsung au demonstrat tehnologia 5G la UNTOLD.', 'Orange and Samsung demonstrated 5G at UNTOLD.'],
    idea: ['o demonstrație 5G în care publicul testează o transmisie live', 'a hands-on 5G livestream demo'],
    check: ['Ce acoperire și echipamente sunt necesare pentru transmisie?', 'What network coverage and equipment would the stream need?'],
  }],
  ['Raiffeisen × InnovX — MoonShotX', {
    id: 'brand-raiffeisen-bank-romania',
    fact: ['Raiffeisen și InnovX au creat MoonShotX pentru companii românești.', 'Raiffeisen and InnovX developed MoonShotX for Romanian companies.'],
    idea: ['un atelier pentru fondatori, cu întâlniri individuale la final', 'a founders’ workshop followed by one-to-one meetings'],
    check: ['Ce firme ar fi eligibile? Participarea nu înseamnă finanțare.', 'Which businesses would qualify? Participation does not imply funding.'],
  }],
  ['InnovX × Raiffeisen — MagicMoon', {
    id: 'brand-innovx',
    fact: ['InnovX și Raiffeisen au lansat MagicMoon pentru fondatori.', 'InnovX and Raiffeisen launched MagicMoon for founders.'],
    idea: ['o sesiune de feedback pe prezentările fondatorilor', 'a feedback session on founders’ pitches'],
    check: ['Cine selectează proiectele și cine oferă feedback?', 'Who would select the projects and review the pitches?'],
  }],
  ['JamilaCuisine — format video cu produse Lidl', {
    id: 'creator-jamilacuisine',
    fact: ['JamilaCuisine a arătat într-o rețetă video cum alege ingrediente de la Lidl.', 'A JamilaCuisine video recipe featured ingredients bought at Lidl.'],
    idea: ['un clip cu o rețetă, de la lista de cumpărături la prima porție', 'a recipe video from shopping list to first serving'],
    check: ['Putem arăta produsul în rețetă și refolosi secvența?', 'Could the product appear in the recipe and could we reuse that clip?'],
  }],
  ['Andrei Roșu — portofoliu de sport și evenimente', {
    id: 'creator-andrei-rosu',
    fact: ['Andrei Roșu a legat alergarea de strângerea de fonduri.', 'Andrei Roșu has linked running with fundraising.'],
    idea: ['o provocare pe kilometri cu o cauză aleasă de comunitate', 'a mileage challenge for a cause chosen by the community'],
    check: ['Cum se verifică kilometrii și contribuțiile?', 'How would mileage and contributions be verified?'],
  }],
  ['Global Talent United — portofoliu Carmen Fit', {
    id: 'creator-carmen-fit',
    fact: ['Agenția care o reprezintă pe Carmen Fit menționează ateliere de fitness.', 'Carmen Fit’s agency lists fitness workshops.'],
    idea: ['o încălzire ghidată, filmată și în varianta pentru acasă', 'a guided warm-up with a filmed home version'],
    check: ['Ce adaptări putem oferi pentru începători?', 'What adaptations could we offer beginners?'],
  }],
  ['Beach, Please! — echipa de organizare', {
    id: 'creator-selly',
    fact: ['Selly face parte din echipa de conducere Beach, Please!', 'Beach, Please! lists Selly on its leadership team.'],
    idea: ['un interviu despre deciziile din culisele unei producții', 'a behind-the-scenes interview about production decisions'],
    check: ['Există conflicte cu partenerii sau drepturile festivalului?', 'Could this conflict with existing festival partners or rights?'],
  }],
  ['Bucharest Gaming Week — profil Ovvy', {
    id: 'creator-ovvy',
    fact: ['Bucharest Gaming Week l-a inclus pe Ovvy în programul creatorilor.', 'Bucharest Gaming Week listed Ovvy in its creator programme.'],
    idea: ['un meci demonstrativ cu provocări propuse de fani', 'an exhibition game with fan challenges'],
    check: ['Ce joc și ce drepturi de retransmisie ar fi disponibile?', 'Which game and streaming rights would be available?'],
  }],
  ['Global Talent United — Povești din București', {
    id: 'creator-povesti-din-bucuresti',
    fact: ['Povești din București documentează locuri și experiențe culinare locale.', 'Povești din București covers local venues and food experiences.'],
    idea: ['un traseu video între trei locuri din același cartier', 'a video tour of three stops in one neighbourhood'],
    check: ['Putem obține acces la filmare în fiecare locație?', 'Could we secure filming access at each stop?'],
  }],
  ['Valentin Bosioc — formatul Full Body Ignition', {
    id: 'creator-valentin-bosioc',
    fact: ['Full Body Ignition include demonstrații video de exerciții.', 'Full Body Ignition includes exercise demonstrations on video.'],
    idea: ['o serie de trei clipuri cu variante ale aceluiași exercițiu', 'a three-part video series on variations of one exercise'],
    check: ['Ce variante pot fi filmate fără echipament?', 'Which variations could we film without equipment?'],
  }],
  ['Global Talent United · Iuliana Beregoi', {
    id: 'creator-iuliana-beregoi',
    fact: ['Iuliana Beregoi are în portofoliu atât vloguri, cât și muzică.', 'Iuliana Beregoi’s portfolio spans vlogs and music.'],
    idea: ['un vlog din studio până la repetiția pe scenă', 'a vlog from the recording studio to stage rehearsal'],
    check: ['Ce fragmente muzicale putem include în montaj?', 'Which music excerpts could we include in the edit?'],
  }],
  ['Global Talent United · BRomania', {
    id: 'creator-bromania',
    fact: ['BRomania are experiență în actorie și regie.', 'BRomania’s credits include acting and directing.'],
    idea: ['un scurtmetraj cu două finaluri între care publicul votează', 'a short film with two endings for viewers to vote on'],
    check: ['Cum se împart regia, interpretarea și producția?', 'How would directing, acting and production be split?'],
  }],
  ['Global Talent United · Creatza', {
    id: 'creator-creatza',
    fact: ['Creatza combină vlogul de lifestyle cu umorul.', 'Creatza combines lifestyle vlogs and comedy.'],
    idea: ['un sketch despre o situație de zi cu zi sugerată de public', 'a sketch built on an everyday situation suggested by viewers'],
    check: ['Cum păstrăm tonul creatorului când includem mesajul?', 'How could we keep the creator’s voice in the script?'],
  }],
  ['Global Talent United · Irina Deaconescu', {
    id: 'creator-irina-deaconescu',
    fact: ['Irina Deaconescu publică vloguri despre modă și lifestyle.', 'Irina Deaconescu’s portfolio includes fashion and lifestyle vlogs.'],
    idea: ['un ghid video cu trei ținute pentru același context', 'a styling guide with three outfits for one occasion'],
    check: ['Ce produse se pot combina fără conflicte de exclusivitate?', 'Which products could be styled together without exclusivity conflicts?'],
  }],
])

type Direction = [purpose: Pair, decision: Pair]
const campaign: Direction = [
  ['o campanie comună', 'a joint campaign'],
  ['Ce canal ar aduce un public nou pentru ambii parteneri?', 'Which channel could reach people new to both partners?'],
]
const sponsorship: Direction = [
  ['o sponsorizare', 'a sponsorship'],
  ['Ar fi posibilă o contribuție financiară sau doar sprijin în natură?', 'Would cash support be possible, or only in-kind support?'],
]
const production: Direction = [
  ['o producție comună', 'a joint production'],
  ['Cine acoperă producția și unde putem publica materialul?', 'Who would cover production and where could we publish the work?'],
]

const directions: Partial<Record<Objective, Direction>> = {
  brand_copromote: campaign,
  brand_cobuild: [['o lansare comună de produs', 'a joint product launch'], ['Ce putem testa împreună înainte de lansare?', 'What could we test together before launch?']],
  artist_brands: [['o colaborare artistică plătită', 'a paid artist partnership'], ['Ce buget există pentru artist, separat de producție?', 'Is there a separate artist fee beyond production costs?']],
  artist_ambassadorship: [['un parteneriat de imagine', 'an ambassador partnership'], ['Ce perioadă și ce exclusivitate ar presupune asocierea?', 'What term and exclusivity would the partnership involve?']],
  paid_campaigns: [['o campanie plătită de conținut', 'a paid creator campaign'], ['Care ar fi tariful pentru conținut, separat de drepturile de reclamă?', 'What is the content fee excluding advertising rights?']],
  creator_affiliate: [['o colaborare prin afiliere', 'an affiliate partnership'], ['Cum putem atribui vânzările și când se plătește comisionul?', 'How could we attribute sales and when would commission be paid?']],
  find_sponsors: [['o sponsorizare de festival', 'a festival sponsorship'], sponsorship[1]],
  festival_brand_activation: [['o activare de festival', 'a festival activation'], ['Ce capacitate putem asigura între două concerte?', 'How many people could we serve between sets?']],
  campaign_creators: [['o campanie cu un creator', 'a creator campaign'], ['Ce audiență nouă a atins un format similar?', 'What new audience did a comparable format reach?']],
  creator_conversions: [['o campanie de conversie', 'a conversion campaign'], ['Putem măsura comenzile sau înscrierile cu un cod dedicat?', 'Could we track orders or sign-ups with a dedicated code?']],
  artist_release_content: [['lansarea piesei', 'a music release'], ['Ce fragment putem publica înainte de lansare?', 'Which excerpt could we share before release?']],
  artist_video: [['o sesiune live filmată', 'a filmed live session'], ['Cine aprobă montajul și drepturile muzicale?', 'Who would clear the edit and music rights?']],
  content_partners: production,
  creator_copromote: [['promovare reciprocă', 'cross-promotion'], ['Cum măsurăm publicul nou pe fiecare canal?', 'How could we measure new viewers on each channel?']],
  promote_festival: [['promovarea festivalului', 'festival promotion'], ['Putem publica înainte de anunțul programului?', 'Could we post before the line-up announcement?']],
  sell_festival_tickets: [['vânzarea de bilete', 'ticket sales'], ['Putem urmări biletele vândute printr-un cod dedicat?', 'Could we track tickets sold with a dedicated code?']],
}

function direction(filters: MatchFilters): Direction {
  const { intent, role, goal, requesterRole } = filters
  if (intent && Object.hasOwn(directions, intent)) {
    const objective = objectives[intent]
    if (objective.role === requesterRole && objective.target === role && objective.goal === goal) return directions[intent]!
  }
  if (goal === 'Finanțare') return sponsorship
  if (goal === 'Produse și servicii') return role === 'creator' ? production :
    [['un schimb de produse sau servicii', 'an in-kind partnership'], ['Cine furnizează materialele și cine acoperă logistica?', 'Who would supply materials and cover logistics?']]
  if (goal === 'Clienți noi') return directions.creator_conversions!
  return role === 'creator' ? directions.campaign_creators! : campaign
}

export function catalogAngle(row: Partner, filters: MatchFilters, lang: Language) {
  if (!row.catalogKey || row.catalogKey !== row.id || row.live || row.demo || row.grounded) return
  const source = row.evidence[0]
  if (!source?.detail || row.id !== filters.role + '-' + normalize(row.name).replace(/[^a-z0-9]+/g, '-')) return
  const angle = angles.get(source.title)
  if (!angle || angle.id !== row.id || !catalogEnglish.has(source.detail)) return
  const [purpose, decision] = direction(filters)
  const fact = pick(lang, angle.fact)
  const idea = pick(lang, angle.idea)
  const aim = pick(lang, purpose)
  const check = pick(lang, angle.check)
  const question = pick(lang, decision)
  return {
    summary: fact + ' ' + pick(lang, [`Pentru ${aim}, propune ${idea}.`, `For ${aim}, propose ${idea}.`]),
    tradeOff: check + ' ' + question,
    fact, idea, aim, check, question,
  }
}
