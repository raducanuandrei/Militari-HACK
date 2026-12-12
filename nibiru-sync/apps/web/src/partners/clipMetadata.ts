// Public oEmbed only. A clip is never identity evidence or input to ranking.
// Preserve YouTube's title and unmodified linked thumbnail; never inject its HTML.
// Attribution icon: https://developers.google.com/static/site-assets/logo-youtube.svg
const channels = new Map([
  ['Q0mJyXbMJaE', '@MGK666'],
  ['AlkwRe0yFFc', '@bvcoviaofficial'],
  ['6K5OO-9vs94', '@nusuntian'],
  ['yHwdYR-96MI', '@NANEmernic'],
  ['POmFABZYoo4', '@MicutzuStandupOfficial'],
  ['HZaNEtdMVmY', '@oskyrecords'],
  ['lajvVPPbNfs', '@Aztegramul'],
  ['skK5KIFeVt0', '@EMYALUPEI'],
  ['Etpd-6X0bhc', '@JERRYCO'],
  ['TMu71cAON8Y', '@MACANACHEORIGINAL'],
  ['_QJhFqp_JKA', '@GuessWhoRomania'],
])

export type Clip = { title: string; url: string; interview?: true }
export type Cover = { url: string; title: string; thumbnail: string }

export function videoId(url: string) {
  const match = /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url)
  return match && channels.has(match[1]) ? match[1] : ''
}

export function checkedCover(url: string, value: unknown): Cover | undefined {
  const id = videoId(url)
  if (!id || !value || typeof value !== 'object') return
  const row = value as Record<string, unknown>
  if (row.provider_name !== 'YouTube' || row.type !== 'video'
    || row.author_url !== 'https://www.youtube.com/' + channels.get(id)
    || row.thumbnail_url !== 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg'
    || typeof row.title !== 'string' || !row.title.trim() || row.title.length > 200) return
  return { url, title: row.title, thumbnail: row.thumbnail_url }
}

export function hasCover(clip: Clip | undefined): clip is Clip {
  return !!clip && !!videoId(clip.url)
}

// An optional manifest is generated into dist only. It can start the CDN image
// request while the browser re-checks YouTube, but never overrides a fresh reply.
export function initialCover(url: string, value: unknown, now: number): Cover | undefined {
  if (!value || typeof value !== 'object') return
  const { fetched, clips } = value as Record<string, unknown>
  if (typeof fetched !== 'number' || !Number.isSafeInteger(fetched) || fetched <= 0 ||
    now < fetched || now - fetched >= 7 * 86400_000 || !clips || typeof clips !== 'object') return
  return checkedCover(url, (clips as Record<string, unknown>)[videoId(url)])
}
