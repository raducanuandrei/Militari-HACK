import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { ConnectInbox } from './ConnectInbox'
import { GmailConnection } from './GmailOutreach'
import { ownerKey, reminder, summaries } from './connectTools'

describe('Connect', () => {
  it('does not render offers, a send button or an email composer before authorization', () => {
    const html = renderToStaticMarkup(<><ConnectInbox /><GmailConnection /></>)
    expect(html).toContain('Verificăm ofertele')
    expect(html).toContain('Răspunsurile prin e-mail rămân în Gmail')
    expect(html).not.toMatch(/<form|<input|Trimite prin Gmail|mailto:/)
  })

  it('keeps only timeline fields from summaries and rejects unknown statuses', () => {
    const offer = { id: 'key', title: 'Proiect', partnerName: 'Echipă', createdAt: '2026-09-11', status: 'pending', ownerToken: 'sensitive', note: 'private' }
    expect(JSON.stringify(summaries({ offers: [offer] }))).not.toMatch(/sensitive|private/)
    expect(() => summaries({ offers: [{ ...offer, status: 'signed' }] })).toThrow()
    expect(() => summaries({ offers: [{ ...offer, createdAt: 'bad-date' }] })).toThrow()
    expect(() => summaries({ offers: Array(21).fill(offer) })).toThrow()
  })

  it('accepts only private management links on the same origin and route', () => {
    const page = new URL('https://test.invalid/app/#connect')
    const key = 'x'.repeat(43)
    expect(ownerKey('https://test.invalid/app/#manage=' + key, page)).toBe(key)
    for (const prefix of ['https://other.invalid/app/#manage=', 'https://test.invalid/#manage=', 'https://test.invalid/app/#offer=',
      'https://test.invalid/app/?q=#manage=', 'https://alias@test.invalid/app/#manage=', '#manage=']) {
      expect(ownerKey(prefix + key, page)).toBe('')
    }
  })

  it('creates a personal calendar file with no invitees or injectable properties', () => {
    const now = new Date('2026-01-01T00:00:00Z')
    const item = { title: 'Colaborare;\r\nATTENDEE:abc', partnerName: 'București, '.repeat(11) }
    const file = reminder(item, new Date('2026-02-01T10:00:00+02:00'), now)
    expect(file).toContain('DTSTART:20260201T080000Z')
    expect(file).toContain('CLASS:PRIVATE')
    expect(file).not.toMatch(/\r\n(?:ATTENDEE|METHOD|ORGANIZER|URL)/)
    expect(file.split('\r\n').every(line => new TextEncoder().encode(line).length <= 75)).toBe(true)
    expect(file.replaceAll('\r\n ', '')).toContain('București\\, '.repeat(11))
    expect(() => reminder(item, now, now)).toThrow()
  })
})
