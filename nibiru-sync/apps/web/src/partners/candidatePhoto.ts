import { commonsPortrait } from './discoveryModel'
import type { Partner, Portrait } from './discoveryModel'

// Last resort for unillustrated public artists. No brief, identifier, free text
// from the user or search result ever goes back into discovery or its scores.
export function candidateQuery(partner: Pick<Partner, 'live' | 'id' | 'name' | 'evidence'>) {
  const { live, id, name, evidence } = partner
  if (!live || !/^wd-Q[1-9]\d{0,11}$/.test(id)
    || !evidence.some(e => e.url === 'https://www.wikidata.org/wiki/' + id.slice(3))
    || !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .’'-]{3,63}$/u.test(name)
    || !/\p{L}/u.test(name)) return
  const params = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', generator: 'search',
    gsrnamespace: '6', gsrsearch: 'intitle:"' + name + '"', gsrlimit: '3',
    prop: 'imageinfo', iiprop: 'url|mime|thumbmime|extmetadata|badfile', iiurlwidth: '500', iilimit: '1',
    iiextmetadatalanguage: 'en', origin: '*',
    iiextmetadatafilter: 'License|LicenseShortName|LicenseUrl|Artist|Restrictions|Attribution|Categories|ImageDescription',
  })
  return 'https://commons.wikimedia.org/w/api.php?' + params
}

function record(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? value as Record<string, unknown> : {}
}

function part(value: unknown) {
  return typeof value === 'string' && value.length < 4096 ? value : ''
}

function tokens(text: string) {
  return text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
}

function parse(page: Record<string, unknown>, name: string) {
  if (page.ns !== 6 || page.imagerepository !== 'local' || page.badfile !== false
    || 'redirect' in page || 'missing' in page || 'invalid' in page
    || !Array.isArray(page.imageinfo) || page.imageinfo.length !== 1) return
  const title = /^File:([^/\\?#%]+\.(?:png|jpe?g|webp))$/i.exec(part(page.title))?.[1]
  if (!title || title.includes('..') || /\b(logo|signature|wordmark|autograph|flag|poster|cover|map|nude|explicit)\b/i.test(title)) return
  const base = tokens(title.replace(/\.[^.]+$/, ''))
  const key = tokens(name)
  if (!key || !(' ' + base + ' ').includes(' ' + key + ' ')) return
  const info = record(page.imageinfo[0])
  if ('filehidden' in info || info.badfile || info.mime !== info.thumbmime
    || !/^image\/(?:png|jpeg|webp)$/.test(part(info.mime))) return
  const meta = record(info.extmetadata)
  const field = (k: string) => part(record(meta[k]).value)
  const context = tokens([base, field('Categories'), field('ImageDescription').replace(/<[^>]*>/g, ' ')].join(' '))
  if (!/\b(concerts?|festivals?|musicians?|music|rappers?|rap|singers?|vocalists?|live performance|concertul|cântăreț|cântăreață|muzică|rappeur|sänger|chanteur|cantante)\b/u.test(context)
    || /\b(nudity|nudism|pornography|sexual|logos|maps)\b/.test(context)) return
  // One-word stage names easily match other people's surnames.
  if (!key.includes(' ') && base !== key && !(base.startsWith(key + ' ')
    && /^(?:\d{1,4}|at|in|live|concert|festival|rapper|singer)\b/.test(base.slice(key.length + 1)))) return
  const credit = (k: string) => field(k).replace(/<\/?(?:a|span|b|i|em|strong|p|div|br|small)\b[^>]*>/gi, '')
    .replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim()
  const author = credit('Artist')
  const artist = credit('Attribution') || author
  if (!author || !artist.includes(author) || artist.length > 160 || /[<>@]|https?:|www\.|\bunknown\b|\d{7}/i.test(artist)
    || !('Restrictions' in meta) || record(meta.Restrictions).value !== '') return
  const license = field('LicenseShortName').replace(/^CC0$/, 'CC0 1.0')
  const expected = license === 'CC0 1.0' ? 'cc-zero' : license.toLowerCase().replaceAll(' ', '-')
  if (expected !== field('License')) return
  // Reuse the same filename, allowlisted host and license validator as P18.
  const clean = (url: string) => url.replace(/\?utm_\w+=[\w.-]+(?:&utm_\w+=[\w.-]+)*$/, '')
  const thumbnailUrl = clean(part(info.thumburl)).replace(/^https:\/\/thumb\.wikimedia\.org\//, 'https://upload.wikimedia.org/')
  return commonsPortrait({
    title, artist, license, thumbnailUrl, sourceUrl: clean(part(info.descriptionurl)),
    licenseUrl: field('LicenseUrl').replace(/^(?:http:)?\/\//, 'https://').replace(/\/?$/, '/'),
  }, 'artist')
}

export function candidatePhoto(value: unknown, name: string): Portrait | undefined {
  const data = record(value)
  const pages = record(data.query).pages
  if (data.error || data.warnings || !Array.isArray(pages) || pages.length > 3) return
  for (const page of pages) {
    const photo = parse(record(page), name)
    if (photo) return photo
  }
}
