import { useListing } from './internalDirectory'
import { ListingTerms } from './InternalConnect'
import { useLocale } from '../i18n/locale'
import { optionLabel } from '../i18n/options'
import { catalogDisplay } from './catalogDisplay'
import type { Brief, Partner } from './discoveryModel'
import './partnerFit.css'

// Use the catalog's own matched labels, not the requested filters: asking for
// Trap + Rock and finding only Trap does not establish a match for Rock.
// Older API and Pages responses use different wording for the same gap.
function artistEvidence(partner: Partner, display: Partner, brief: Brief, { t, locale }: ReturnType<typeof useLocale>) {
  const unknown = t('Nu avem un reper pentru aceste criterii.', 'No evidence for these criteria.')
  const unresolved = partner.cons[0] || partner.concern || t('Disponibilitate necunoscută.', 'Availability unknown.')
  if (partner.live) {
    return { pro: partner.pros[0] || partner.category || unknown, con: unresolved }
  }
  const genreLabel = 'Gen sau format comun: '
  const genres = partner.pros.find(reason => reason.startsWith(genreLabel))?.slice(genreLabel.length).replace(/\.$/, '')
    .split(', ').map(label => optionLabel(locale, label)).join(', ')
  const city = partner.pros.includes('Precedent în orașul ales.') ? brief.city : ''
  const title = display.evidence[0]?.title || ''
  const prefix = partner.name + ' · '
  const source = title.startsWith(prefix) ? title.slice(prefix.length) : title
  const pro = [genres, source.toLocaleLowerCase('ro').includes(city.toLocaleLowerCase('ro')) ? '' : city, source].filter(Boolean).join(' · ') || unknown
  if (brief.genres.length && [
    'Preferințele alese nu sunt documentate în acest profil.',
    'Niciunul dintre genurile alese nu e documentat aici.',
    'Genul ales nu este documentat în acest profil.',
  ].includes(unresolved)) {
    return { pro, con: t('Gen nedocumentat aici: ', 'Genre not documented here: ') + brief.genres.map(label => optionLabel(locale, label)).join(', ') + '.' }
  }
  if (brief.city && unresolved === 'Nu avem un precedent local pentru orașul ales.') {
    return { pro, con: t('Catalogul nu confirmă apariții în ', 'No documented appearances in ') + brief.city + '.' }
  }
  return { pro, con: display.cons[0] || unresolved }
}

export function ArtistFit({ partner, brief, report = false }: { partner: Partner; brief: Brief; report?: boolean }) {
  const language = useLocale()
  const { t } = language
  const listing = useListing(partner)
  const display = catalogDisplay(partner, language.locale)
  const { pro, con } = artistEvidence(partner, display, brief, language)
  // Catalog suggestions may include a second sentence with the concrete
  // booking question. Surface it instead of repeating an unknown contact or a
  // date already on the card. Do not reinterpret free-form Gemini text.
  const question = partner.live ? null : display.activation.match(/\.\s+((?:Confirmă|Clarifică|Cere|Separă|Confirm|Clarify|Ask|Separate|Check) .+)$/u)?.[1]
  const idea = question ? display.activation.slice(0, -question.length).trim() : display.activation
  const reason = partner.cons[0] ?? partner.concern ?? ''
  const ask = question && (reason === 'Canalul de colaborare trebuie confirmat.' || /^Precedent din 20\d{2};/.test(reason))
  return <>
    <div className="nb-procontra nb-artist-fit">
      <div className="nb-reason"><h3>PRO</h3><p>{pro}</p></div>
      <div className="nb-reason"><h3>{t('CONTRA', 'CON')}</h3><p>{ask ? question : con}</p></div>
      {partner.activation && <div className="nb-reason"><h3>{t('IDEE', 'IDEA')}</h3><p>{report && !ask ? display.activation : idea}</p></div>}
    </div>
    {report && partner.evidence[0]?.detail && <p className="nb-small">{display.evidence[0].detail}</p>}
    {listing ? <ListingTerms item={listing} eventDate={brief.eventDate} compact /> : <div className="nb-artist-terms">
      <span>{partner.costEur === null ? t('Onorariu necunoscut', 'Fee unknown') : t('Onorariu: ', 'Fee: ') + partner.costEur.toLocaleString(t('ro-RO', 'en-GB')) + ' €'}</span>
      <span>{partner.contactUrl ? t('Pagină de contact', 'Contact page') : t('Contact neconfirmat', 'Contact unconfirmed')}</span>
    </div>}
  </>
}
