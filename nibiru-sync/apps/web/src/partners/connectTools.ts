export const offerStatus = {
  pending: 'Așteaptă răspuns',
  expired: 'Expirată',
  interested: 'Interes confirmat',
  declined: 'Refuzată',
  counter: 'Contraofertă',
}
export type OfferSummary = {
  id: string; partnerName: string; title: string; status: keyof typeof offerStatus
  createdAt: string; expiresAt?: string; repliedAt?: string
}

function optionalDate(value: unknown) {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : undefined
}

export function summaries(payload: unknown): OfferSummary[] {
  if (!payload || typeof payload !== 'object' || !('offers' in payload) || !Array.isArray(payload.offers)
    || payload.offers.length > 20) throw new Error()
  return payload.offers.map(row => {
    if (!row || typeof row.id !== 'string' || typeof row.partnerName !== 'string'
      || typeof row.title !== 'string' || typeof row.status !== 'string' || !Object.hasOwn(offerStatus, row.status)
      || !optionalDate(row.createdAt)) throw new Error()
    // Never retain links, tokens, private notes, or deal terms here.
    const { id, title, partnerName, status, createdAt } = row
    return { id, title, partnerName, status, createdAt, expiresAt: optionalDate(row.expiresAt), repliedAt: optionalDate(row.repliedAt) }
  })
}

export function ownerKey(value: string, page: URL) {
  try {
    const link = new URL(value)
    if (link.origin !== page.origin || link.pathname !== page.pathname || link.search || link.username || link.password) return ''
    return link.hash.match(/^#manage=([A-Za-z0-9_-]{43})$/)?.[1] ?? ''
  } catch { return '' }
}

// RFC 5545 TEXT escapes and line folding, counting octets rather than JavaScript code units.
function summaryLine(label: string) {
  const clean = label.replace(/[\\;,]/g, '\\$&').replace(/[\r\n]+/g, ' ')
  const encoder = new TextEncoder()
  let out = '', used = 0
  for (const char of 'SUMMARY:' + clean) {
    const size = encoder.encode(char).length
    if (used + size > 75) { out += '\r\n '; used = 1 }
    out += char
    used += size
  }
  return out
}

export function reminder(item: Pick<OfferSummary, 'title' | 'partnerName'>, when: Date, now: Date, locale: 'ro' | 'en' = 'ro') {
  if (!(when > now)) throw new Error('Alege o dată viitoare.')
  const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z'
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SYNQ//Connect//' + locale.toUpperCase(), 'BEGIN:VEVENT',
    'UID:' + crypto.randomUUID() + '@nibiru.invalid', 'DTSTAMP:' + stamp(now), 'DTSTART:' + stamp(when),
    'DURATION:PT15M', 'CLASS:PRIVATE', summaryLine((locale === 'en' ? 'Follow up with ' : 'Revino la ') + item.partnerName + ' · ' + item.title),
    'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n')
}
