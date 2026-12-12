import type { Brief, Partner } from './discoveryModel'
import './partnerFit.css'

// Use the catalog's own matched labels, not the requested filters: asking for
// Trap + Rock and finding only Trap does not establish a match for Rock.
// Older API and Pages responses use different wording for the same gap.
function artistEvidence(partner: Partner, brief: Brief) {
  const unknown = 'Nu avem un reper pentru aceste criterii.'
  const unresolved = partner.cons[0] || partner.concern || 'Disponibilitate necunoscută.'
  if (partner.live) {
    return { pro: partner.pros[0] || partner.category || unknown, con: unresolved }
  }
  const genreLabel = 'Gen sau format comun: '
  const genres = partner.pros.find(reason => reason.startsWith(genreLabel))?.slice(genreLabel.length).replace(/\.$/, '')
  const city = partner.pros.includes('Precedent în orașul ales.') ? brief.city : ''
  const title = partner.evidence[0]?.title || ''
  const prefix = partner.name + ' · '
  const source = title.startsWith(prefix) ? title.slice(prefix.length) : title
  const pro = [genres, source.toLocaleLowerCase('ro').includes(city.toLocaleLowerCase('ro')) ? '' : city, source].filter(Boolean).join(' · ') || unknown
  if (brief.genres.length && [
    'Preferințele alese nu sunt documentate în acest profil.',
    'Niciunul dintre genurile alese nu e documentat aici.',
    'Genul ales nu este documentat în acest profil.',
  ].includes(unresolved)) {
    return { pro, con: 'Gen nedocumentat aici: ' + brief.genres.join(', ') + '.' }
  }
  if (brief.city && unresolved === 'Nu avem un precedent local pentru orașul ales.') {
    return { pro, con: 'Catalogul nu confirmă apariții în ' + brief.city + '.' }
  }
  return { pro, con: unresolved }
}

export function ArtistFit({ partner, brief, report = false }: { partner: Partner; brief: Brief; report?: boolean }) {
  const { pro, con } = artistEvidence(partner, brief)
  // Catalog suggestions may include a second sentence with the concrete
  // booking question. Surface it instead of repeating an unknown contact or a
  // date already on the card. Do not reinterpret free-form Gemini text.
  const question = partner.live ? null : partner.activation.match(/\.\s+((?:Confirmă|Clarifică|Cere|Separă) .+)$/u)?.[1]
  const idea = question ? partner.activation.slice(0, -question.length).trim() : partner.activation
  const ask = question && (con === 'Canalul de colaborare trebuie confirmat.' || /^Precedent din 20\d{2};/.test(con))
  return <>
    <div className="nb-procontra nb-artist-fit">
      <div className="nb-reason"><h3>PRO</h3><p>{pro}</p></div>
      <div className="nb-reason"><h3>CONTRA</h3><p>{ask ? question : con}</p></div>
      {partner.activation && <div className="nb-reason"><h3>IDEE</h3><p>{report && !ask ? partner.activation : idea}</p></div>}
    </div>
    {report && partner.evidence[0]?.detail && <p className="nb-small">{partner.evidence[0].detail}</p>}
    <div className="nb-artist-terms">
      <span>{partner.costEur === null ? 'Onorariu necunoscut' : 'Onorariu: ' + partner.costEur.toLocaleString('ro-RO') + ' €'}</span>
      <span>{partner.contactUrl ? 'Pagină de contact' : 'Contact neconfirmat'}</span>
    </div>
  </>
}
