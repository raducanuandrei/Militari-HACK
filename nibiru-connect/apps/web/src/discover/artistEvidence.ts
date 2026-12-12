import type { Pair } from './model'

type Stage = 'festival' | 'concert' | 'dj' | 'comedy'
type ArtistType = 'solo' | 'band' | 'dj' | 'comedian'
export type ArtistCriterion = 'lineup' | 'headliner' | 'campaign' | 'ambassador' | 'collaboration' | 'soundtrack'
type Claim = { title: string; url: string; summary: Pair }
type Profile = {
  genres: string[]
  artistType: ArtistType
  stage: Stage
  locations?: string[] // Only event locations stated in the cited source.
  caseFor: Pair
  bookingCheck: Pair
  collaborationCheck: Pair
  work?: Claim
  // The format of the additional public precedent, not a proven commercial result.
  workFor?: ArtistCriterion[]
  workAngle?: Pair
}

// The basic facts come from the server's catalog. These editorial notes
// explain *how* to use those facts; suggestions aren't attributed to the artist.
// Additional published work uses an explicit issuer/organiser and its source URL.
export const artistEvidence: Record<string, Profile> = {
  'artist-killa-fonic': {
    genres: ['trap', 'hip hop', 'rap'], artistType: 'solo', stage: 'festival',
    locations: ['costinesti'],
    caseFor: ['un slot trap cu precedent într-un program de festival', 'a trap slot with a documented festival booking announcement'],
    bookingCheck: ['Cere setlistul propus și confirmă dacă teaserul de lineup poate include un fragment live.', 'Request the proposed set list and ask if the line-up teaser can use a live excerpt.'],
    collaborationCheck: ['Clarifică dacă activarea ar fi o apariție, muzică licențiată sau ambele. Drepturile sunt separate.', 'Decide whether the activation needs an appearance, licensed music, or both. The rights are separate.'],
    work: { title: 'Global Records · Killa Fonic', url: 'https://globalrecords.com/our-artists/killa-fonic/', summary: [
      'Casa de discuri listează „Miami Bici” ca piesă de coloană sonoră.',
      'The label lists “Miami Bici” as a soundtrack release.',
    ] },
    workFor: ['campaign', 'soundtrack'], workAngle: ['un brief de conținut care pornește de la un precedent de coloană sonoră', 'a content brief informed by a soundtrack precedent'],
  },
  'artist-mgk666': {
    genres: ['trap'], artistType: 'solo', stage: 'concert',
    locations: ['costinesti'],
    caseFor: ['un set trap, pornind de la anunțul unui concert în Costinești', 'a trap set, based on a published concert listing in Costinești'],
    bookingCheck: ['Cere o fișă tehnică de festival și oferte separate pentru set, transport și producție.', 'Ask for a festival tech rider and separate quotes for the set, travel and production.'],
    collaborationCheck: ['Tratează concertul ca precedent scenic. Cere exemple de activări sau conținut de brand separat.', 'Treat the concert as a live precedent. Ask separately for examples of brand activations or content.'],
  },
  'artist-ian': {
    genres: ['trap', 'hip hop'], artistType: 'solo', stage: 'festival',
    locations: ['costinesti'],
    caseFor: ['un slot hip-hop/trap bazat pe o apariție listată în arhiva Beach, Please!', 'a hip-hop/trap slot based on a Beach, Please! archive listing'],
    bookingCheck: ['Verifică dacă oferta este pentru un set solo, ce invitați include și dacă se poate filma.', 'Confirm whether the offer covers a solo set, any guests and permission to film.'],
    collaborationCheck: ['Pentru o idee de coloană sonoră, clarifică titularii drepturilor și dacă ai nevoie de o piesă nouă.', 'For a soundtrack concept, confirm the rights holders and whether you need a new track.'],
    work: { title: 'PRO TV · Clanul — Ian × Theo Rose', url: 'https://www.protv.ro/emisiuni/clanul/articol/84155-theo-rose-si-ian-lanseaza-sangele-frate-nu-te-face-piesa-oficiala-a-serialului-clanul', summary: [
      'PRO TV îi creditează pe Ian și Theo Rose pentru piesa oficială a serialului „Clanul”.',
      'PRO TV credits Ian and Theo Rose with the official song for its series “Clanul”.',
    ] },
    workFor: ['campaign', 'soundtrack', 'collaboration'], workAngle: ['un proiect video cu o piesă originală sau licențiată', 'a video project built around an original or licensed song'],
  },
  'artist-rava': {
    genres: ['trap', 'hip hop'], artistType: 'solo', stage: 'festival',
    locations: ['costinesti'],
    caseFor: ['un slot trap bazat pe precedentul din lineup, nu pe cifre de public', 'a trap slot backed by a line-up listing, not audience figures'],
    bookingCheck: ['Cere separat prețul setului și al clipului de anunț și confirmă dacă sunt incluși invitați.', 'Price the set and announcement clip separately and confirm whether they include any guests.'],
    collaborationCheck: ['Dacă brief-ul cere un feature, verifică ce înseamnă contribuția la piesă și cum se aprobă lansarea.', 'If the brief calls for a feature, agree who contributes what to the track and who approves release.'],
    work: { title: 'Seek Music · RAVA × Rafoo — RAVANELLI', url: 'https://www.youtube.com/watch?v=B4P-K8iMUHk', summary: [
      'Lansarea distribuită de Seek Music creditează atât RAVA, cât și Rafoo.',
      'The Seek Music-distributed release credits both RAVA and Rafoo.',
    ] },
    workFor: ['collaboration'], workAngle: ['un feature în studio, cu roluri și credite separate', 'a studio feature with distinct roles and credits'],
  },
  'artist-oscar': {
    genres: ['trap', 'hip hop'], artistType: 'solo', stage: 'festival',
    locations: ['costinesti'],
    caseFor: ['un slot urban cu precedent de festival în Costinești', 'an urban music slot with a festival precedent in Costinești'],
    bookingCheck: ['Întreabă ce repertoriu intră în set și dacă invitații din proiectele anterioare fac parte din oferta actuală.', 'Ask what material is in the set and whether any past guests are part of the current quote.'],
    collaborationCheck: ['Pentru un show-concept, separă numărul de invitați și drepturile de montaj ale clipurilor.', 'For a concept show, agree on the guest count and edit rights for clips separately.'],
    work: { title: 'OSKY · Înapoi La Viață', url: 'https://www.oscarfaceit.com/pages/news', summary: [
      'Arhiva OSKY prezintă un concert „Înapoi La Viață” la Arenele Romane cu mai mulți invitați anunțați.',
      'The OSKY archive lists an “Înapoi La Viață” concert at Arenele Romane with several announced guests.',
    ] },
    workFor: ['lineup'], workAngle: ['un show-concept cu invitați, dacă echipa confirmă formula', 'a concept show with guests, if that line-up can be confirmed'],
  },
  'artist-bvcovia': {
    genres: ['trap', 'hip hop'], artistType: 'solo', stage: 'festival',
    locations: ['costinesti', 'galati', 'timisoara', 'craiova', 'iasi', 'arad'],
    caseFor: ['un slot trap sau un set de deschidere într-un program hip-hop', 'a trap slot or an opening set in a hip-hop programme'],
    bookingCheck: ['Dacă e slot de deschidere, confirmă durata și predarea scenei către următorul act.', 'For an opening slot, confirm set length and stage hand-off to the following act.'],
    collaborationCheck: ['Pentru o serie despre artiști independenți, verifică aprobările de filmare și distribuție.', 'For a feature on independent artists, check filming and distribution approvals.'],
    work: { title: 'Emagic · Artă Și Precizie', url: 'https://www.emagic.ro/sase-artisti-emergenti-vor-deschide-turneul-b-u-g-mafia-arta-si-precizie/', summary: [
      'Emagic îl listează pe BVCOVIA ca act de deschidere anunțat pentru turneul B.U.G. Mafia.',
      'Emagic lists BVCOVIA as an announced opening act for the B.U.G. Mafia tour.',
    ] },
    workFor: ['lineup'], workAngle: ['un slot de deschidere într-un program hip-hop', 'an opening slot in a hip-hop programme'],
  },
  'artist-irina-rimes': {
    genres: ['pop'], artistType: 'solo', stage: 'festival',
    locations: ['cluj napoca', 'cluj'],
    caseFor: ['un moment pop, cu precedent de programare pe scena principală UNTOLD', 'a pop performance, with a main-stage listing in the UNTOLD programme'],
    bookingCheck: ['Confirmă configurația scenei, soundcheck-ul și perioada în care poți promova apariția.', 'Confirm stage layout, soundcheck and when you may promote the appearance.'],
    collaborationCheck: ['Decide dacă vrei o prestație live sau un material promoțional. Nu presupune că drepturile de filmare sunt incluse.', 'Decide whether you need a live performance or promo material. Don’t assume filming is included.'],
  },
  'artist-delia': {
    genres: ['pop'], artistType: 'solo', stage: 'festival',
    locations: ['bontida'],
    caseFor: ['un show pop cu o componentă scenică, nu doar un moment muzical scurt', 'a pop show with stage production rather than just a short musical appearance'],
    bookingCheck: ['Cere o ofertă pentru formatul exact de scenă și verifică ce elemente de producție sunt incluse.', 'Ask for a quote for the specific show and check which production elements it includes.'],
    collaborationCheck: ['Scrie separat ce intră în show și ce trebuie produs pentru campanie; cere aprobare pentru reutilizarea materialelor.', 'Separate the show from the campaign assets and confirm approval to reuse the footage.'],
    work: { title: 'Delia · Acadelia', url: 'https://deliaofficial.com/', summary: [
      'Site-ul artistei prezintă turneul Acadelia ca proiect de spectacol.',
      'The artist’s website presents the Acadelia tour as a live show project.',
    ] },
    workFor: ['lineup'], workAngle: ['un spectacol pop cu producție scenică dedicată', 'a pop show with dedicated stage production'],
  },
  'artist-inna': {
    genres: ['pop', 'dance'], artistType: 'solo', stage: 'concert',
    caseFor: ['un moment pop/dance, cu precedent într-un concert susținut de sponsori', 'a pop/dance performance with a precedent at a sponsor-supported concert'],
    bookingCheck: ['Confirmă dacă e apariție sau concert complet și ce drepturi se pot acorda sponsorilor.', 'Confirm whether it’s an appearance or a full concert, and what rights can be granted to sponsors.'],
    collaborationCheck: ['Precedentul arată un eveniment susținut de branduri, nu un endorsement. Separă vizibilitatea în locație de drepturile la imagine.', 'The precedent is a brand-supported event, not an endorsement. Separate venue exposure from image rights.'],
    workFor: ['campaign'], workAngle: ['un concert cu vizibilitate pentru sponsori, fără a presupune un endorsement', 'a sponsor-supported concert without assuming an endorsement'],
  },
  'artist-subcarpati': {
    genres: ['hip hop', 'folclor'], artistType: 'band', stage: 'festival',
    locations: ['bontida'],
    caseFor: ['un slot care combină hip-hop cu folclor românesc', 'a slot bringing hip-hop and Romanian folk together'],
    bookingCheck: ['Cere formula de trupă, input list-ul și timpul de schimbare pentru o scenă comună.', 'Ask for the band line-up, input list and changeover time on a shared stage.'],
    collaborationCheck: ['Dacă vrei o direcție culturală locală, definește rolul folclorului și clarifică separat drepturile pieselor.', 'If the brief has a local cultural angle, define the folk element and clear the music rights separately.'],
  },
  'artist-byron': {
    genres: ['rock', 'alternative'], artistType: 'band', stage: 'festival',
    locations: ['bucuresti', 'bucharest'],
    caseFor: ['un slot de rock alternativ, cu precedent de festival și format simfonic distinct', 'an alternative-rock slot with a festival precedent and a separate symphonic format'],
    bookingCheck: ['Cere oferte distincte pentru formula de trupă și cea simfonică și confirmă instrumentele și soundcheck-ul.', 'Request separate quotes for band and symphonic sets. Confirm instruments and time for soundcheck.'],
    collaborationCheck: ['Pentru un proiect filmat, definește muzica, montajul și distribuția înainte să tratezi formatul ca disponibil.', 'For a filmed project, specify music, edits and distribution before assuming that format is available.'],
    work: { title: 'Overground Music · byron', url: 'https://overground.ro/roster/byron/', summary: [
      'Agenția descrie apariții de festival, spectacolul simfonic din 2025 și muzică realizată pentru un serial HBO.',
      'The agency describes festival appearances, the 2025 symphonic show and music written for an HBO series.',
    ] },
    workFor: ['campaign', 'soundtrack'], workAngle: ['un brief muzical pentru film sau o producție alternativă', 'a music brief for film or an alternative live production'],
  },
  'artist-dj-project': {
    genres: ['dance'], artistType: 'dj', stage: 'dj',
    caseFor: ['un moment dance de duo pentru care formula de voci contează', 'a dance duo set where the vocal line-up matters'],
    bookingCheck: ['Confirmă dacă show-ul este doar DJ sau include soliști, cine sunt și cum se schimbă riderul.', 'Confirm whether it’s DJ-only or includes singers, who they are and how the tech rider changes.'],
    collaborationCheck: ['Dacă vrei o voce sau o piesă anume, definește versiunea și solicită drepturile aferente.', 'If you want a specific voice or song, name the version and clear those rights.'],
  },
  'artist-manuel-riva': {
    genres: ['house', 'dance', 'electronica', 'indie'], artistType: 'dj', stage: 'dj',
    caseFor: ['un DJ set cu direcție melodic house, nu neapărat un show cu soliști', 'a melodic-house DJ set, not necessarily a show with singers'],
    bookingCheck: ['Confirmă durata, formatul DJ și echipamentul disponibil la schimbarea de scenă.', 'Confirm the DJ format, set length and available gear at changeover.'],
    collaborationCheck: ['Dacă brief-ul este de producție, cere exemple relevante și stabilește separat livrarea fișierelor și licența.', 'For a production brief, ask for relevant examples and agree on file delivery and licensing separately.'],
  },
  'artist-catalin-bordea': {
    genres: ['stand up', 'comedie', 'comedy'], artistType: 'comedian', stage: 'comedy',
    caseFor: ['un segment de stand-up, nu un slot muzical', 'a stand-up segment rather than a music slot'],
    bookingCheck: ['Confirmă tema, durata și limitele de conținut pentru publicul și sponsorii evenimentului.', 'Confirm the theme, length and any content requirements for the event’s audience and sponsors.'],
    collaborationCheck: ['Pentru o apariție de umor, aprobă formatul și regulile editoriale; nu deduce eligibilitatea din portofoliu.', 'For a comedy appearance, agree on format and editorial requirements. A portfolio does not establish suitability.'],
  },
}
