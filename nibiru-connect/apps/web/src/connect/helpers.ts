import { nameOf, type Thread, type Meeting } from './model'
import { formatEur } from '../engine/pricing'
export const purposes = ['Primul contact', 'Prezentare', 'Ofertă comercială', 'Negociere', 'Revenire', 'Invitație']
export const tones = ['Profesional', 'Prietenos', 'Concis', 'Persuasiv']
export function template(t: Thread, i: number, j: number) {
  const { moment: m, price: p } = t.c.proposal
  const person = t.external ? '' : ', ' + nameOf(t)
  const intro = ['Bună ziua', 'Salut', 'Bună', 'Bună ziua'][j] + person + '! '
  const me = t.mine ? t.ownerName : t.partner
  const context = m.title + ' la ' + m.eventName + ' (' + m.date + ')'
  const line = [
    'Sunt din echipa ' + me + '. Putem discuta despre ' + context + '?',
    'Echipa ' + me + ' propune o colaborare pentru ' + context + ', cu ' + m.talent + '.',
    'Propunem ' + context + ' pentru ' + formatEur(p.totalEur) + ', cu drepturi ' + p.rightsLabel + '.',
    'Pentru ' +
      context +
      ', putem revedea drepturile (' +
      p.rightsLabel +
      ') în limita bugetului de ' +
      formatEur(t.c.brief.budgetEur) +
      '?',
    'Revin asupra discuției despre ' + context + '. Ați avut timp să analizați condițiile?',
    'Când aveți 20 de minute pentru o discuție despre ' + context + '?',
  ][i]
  return (
    intro +
    line +
    [
      '\nMulțumesc,\n' + me,
      '\nMi-ar plăcea să aflu cum vi se pare!',
      '',
      '\nPutem stabili împreună următorul pas chiar săptămâna aceasta?',
    ][j]
  )
}
export function ics(m: Meeting, id: string) {
  const stamp = (n: number) => new Date(n).toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z'
  const clean = (s: string) => s.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n')
  const n = Date.parse(m.start)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nibiru Sync//Connect//RO',
    'BEGIN:VEVENT',
    'UID:' + id + '@nibiru.invalid',
    'DTSTAMP:' + stamp(Date.now()),
    'DTSTART:' + stamp(n),
    'DTEND:' + stamp(n + m.minutes * 60000),
    'SUMMARY:' + clean(m.title),
    'DESCRIPTION:' + clean(m.notes),
    ...(m.url ? ['URL:' + m.url] : []),
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
