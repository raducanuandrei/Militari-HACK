import type { Partner, TargetKind } from './discoveryModel'

/** Curated releases only. Never accept a URL or artist identity proposed by a model.
 * Future provider lookups must bind the same QID to the official channel/directory
 * and verify the release there. Missing evidence should stay silent. */
type Release = { artist: string; title: string; video: string; qid?: string }
const releases: Record<string, Release> = {
  'artist-mgk666': { artist: 'MGK666', title: 'X6', video: 'Q0mJyXbMJaE' },
  'artist-killa-fonic': { artist: 'Killa Fonic', title: 'Toshiro Mifune', video: '09Or-73pMXI', qid: 'Q42907726' },
  'artist-bvcovia': { artist: 'Bvcovia', title: 'Te Văd în Trecut (cu Ian)', video: 'AlkwRe0yFFc', qid: 'Q134310202' },
  'artist-ian': { artist: 'Ian', title: 'Rollie Rose Gold (cu Oscar)', video: '6K5OO-9vs94', qid: 'Q134310901' },
  'artist-oscar': { artist: 'Oscar', title: 'Rollie Rose Gold (cu Ian)', video: '6K5OO-9vs94' },
  'artist-inna': { artist: 'Inna', title: 'Hot', video: '8N6PNgh3rBM', qid: 'Q12349' },
  'artist-irina-rimes': { artist: 'Irina Rimes', title: 'Nu știi tu să fii bărbat', video: 'O2JyOz2wFgk', qid: 'Q28589212' },
  'artist-delia': { artist: 'Delia', title: 'Scris în stele', video: 'EWvOMGj0OQY', qid: 'Q1377109' },
  'artist-smiley': { artist: 'Smiley', title: 'De unde vii la ora asta?', video: 'rKjqZH4XQiY', qid: 'Q11011175' },
}

export function musicPreview(kind: TargetKind, partner: Pick<Partner, 'live' | 'id' | 'name' | 'evidence'>) {
  if (kind !== 'artist') return
  const release = partner.live
    ? Object.values(releases).find(item => item.qid && partner.id === 'wd-' + item.qid)
    : Object.hasOwn(releases, partner.id) ? releases[partner.id] : undefined
  if (!release) return
  if (partner.live && !partner.evidence.some(item => item.url === 'https://www.wikidata.org/wiki/' + release.qid)) return
  const name = partner.name.trim().toLowerCase()
  if (name !== release.artist.toLowerCase() && !(release.qid === 'Q1377109' && name === 'delia matache')) return
  return { title: release.title, url: 'https://www.youtube.com/watch?v=' + release.video }
}
