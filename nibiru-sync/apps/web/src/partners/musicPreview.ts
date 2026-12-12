import type { Partner, TargetKind } from './discoveryModel'

/** Curated releases only. Never accept a URL or artist identity proposed by a model.
 * Future provider lookups must bind the same QID to the official channel/directory
 * and verify the release there. Missing evidence should stay silent. */
type Release = { artist: string; title: string; video: string; qid?: string; interview?: true }
const releases: Record<string, Release> = {
  'artist-mgk666': { artist: 'MGK666', title: 'X6', video: 'Q0mJyXbMJaE' },
  'artist-killa-fonic': { artist: 'Killa Fonic', title: 'Toshiro Mifune', video: '09Or-73pMXI', qid: 'Q42907726' },
  'artist-bvcovia': { artist: 'Bvcovia', title: 'Te Văd în Trecut (cu Ian)', video: 'AlkwRe0yFFc', qid: 'Q134310202' },
  'artist-nane': { artist: 'Nane', title: 'Rece', video: 'yHwdYR-96MI', qid: 'Q100347166' },
  'artist-tataee': { artist: 'Tataee', title: 'Interviu cu Vlad Irimia (Tataee) · M.C.N. Podcast 10', video: 'POmFABZYoo4', qid: 'Q3981467', interview: true },
  'artist-ian': { artist: 'Ian', title: 'Rollie Rose Gold (cu Oscar)', video: '6K5OO-9vs94', qid: 'Q134310901' },
  'artist-oscar': { artist: 'Oscar', title: 'Toxic', video: 'HZaNEtdMVmY' },
  'artist-inna': { artist: 'Inna', title: 'Hot', video: '8N6PNgh3rBM', qid: 'Q12349' },
  'artist-irina-rimes': { artist: 'Irina Rimes', title: 'Nu știi tu să fii bărbat', video: 'O2JyOz2wFgk', qid: 'Q28589212' },
  'artist-delia': { artist: 'Delia', title: 'Scris în stele', video: 'EWvOMGj0OQY', qid: 'Q1377109' },
  'artist-azteca': { artist: 'Azteca', title: 'Maybach', video: 'lajvVPPbNfs', qid: 'Q123738761' },
  'artist-byron': { artist: 'byron', title: 'Nouă', video: 'LIC2275QsCc', qid: 'Q5004286' },
  'artist-dj-project': { artist: 'DJ Project', title: 'Inima nebună (cu Mira)', video: 'EH3J02PxY38', qid: 'Q669865' },
  'artist-emy-alupei': { artist: 'Emy Alupei', title: 'Nu uita', video: 'skK5KIFeVt0', qid: 'Q104722897' },
  'artist-exploit': { artist: 'Exploit', title: 'Stop Calling (cu Swervia)', video: 'JNZAVcyWYKg', qid: 'Q56547554' },
  'artist-jerryco': { artist: 'JerryCo', title: 'Un milion de zâmbete (cu ViLLy)', video: 'Etpd-6X0bhc', qid: 'Q6183160' },
  'artist-macanache': { artist: 'Macanache', title: 'Original', video: 'TMu71cAON8Y', qid: 'Q22278954' },
  'artist-mefx': { artist: 'MefX', title: 'Te-aș fura (Guess Who feat. MefX)', video: '_QJhFqp_JKA', qid: 'Q18541788' },
  'artist-miss-platnum': { artist: 'Miss Platnum', title: 'Glück & Benzin (cu Yasha)', video: 'jUL_Zx5ex2w', qid: 'Q36995' },
  'artist-nicoleta-matei': { artist: 'Nicoleta Matei', title: 'Dulce fericire (Nico feat. Matthias)', video: 'ZNSLQKr0GS4', qid: 'Q287410' },
  'artist-olivia-addams': { artist: 'Olivia Addams', title: 'Stranger', video: 'zpQbBvAPmvQ', qid: 'Q101835476' },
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
  return { title: release.title, interview: release.interview, url: 'https://www.youtube.com/watch?v=' + release.video }
}
