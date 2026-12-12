import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { checkedCover, initialCover, hasCover } from './clipMetadata'
import { MusicCover } from './MusicCover'
import { musicPreview } from './musicPreview'

describe('Separate YouTube cover, not a portrait or a ranking signal', () => {
  it.each([
    ['MGK666', 'Q0mJyXbMJaE', '@MGK666'],
    ['Bvcovia', 'AlkwRe0yFFc', '@bvcoviaofficial'],
    ['Ian', '6K5OO-9vs94', '@nusuntian'],
    ['Nane', 'yHwdYR-96MI', '@NANEmernic'],
    ['Tataee', 'POmFABZYoo4', '@MicutzuStandupOfficial'],
    ['Oscar', 'HZaNEtdMVmY', '@oskyrecords'],
  ])('links the verified %s video without inserting player markup or resolving a thumbnail before visibility', (name, video, author) => {
    const clip = musicPreview('artist', { name, id: 'artist-' + name.toLowerCase(), evidence: [] })
    expect(hasCover(clip)).toBe(true)
    if (!clip) throw new Error('Missing clip')
    const html = renderToStaticMarkup(<MusicCover clip={clip} />)
    const raw = {
      provider_name: 'YouTube', type: 'video', author_url: 'https://www.youtube.com/' + author,
      title: 'Titlu oficial', thumbnail_url: 'https://i.ytimg.com/vi/' + video + '/hqdefault.jpg',
      html: '<iframe src="https://invalid.invalid/"></iframe>',
    }
    expect(html).toContain('href="https://www.youtube.com/watch?v=' + video + '"')
    expect(html).toContain(name === 'Tataee' ? 'Interviu pe YouTube' : 'Videoclip pe YouTube')
    expect(html).toContain('Imagine ilustrativă')
    expect(html).toContain('festival.webp')
    expect(html.indexOf('Imagine ilustrativă')).toBeLessThan(html.indexOf('<a '))
    expect(html).not.toMatch(/<iframe|i\.ytimg|autoplay/i)
    expect(checkedCover(clip.url, raw)).toEqual({ url: clip.url, title: raw.title, thumbnail: raw.thumbnail_url })
    const now = 1800000000000
    const manifest = { fetched: now, clips: { [video]: raw } }
    expect(initialCover(clip.url, manifest, now)?.thumbnail).toBe(raw.thumbnail_url)
    expect(initialCover(clip.url, manifest, now - 1)).toBeUndefined()
    expect(initialCover(clip.url, manifest, now + 7 * 86400_000)).toBeUndefined()
    expect(initialCover(clip.url, { ...manifest, clips: { [video]: { ...raw, author_url: 'unknown' } } }, now)).toBeUndefined()
    for (const invalid of [{ author_url: 'https://www.youtube.com/@mgk' }, { title: '' },
      { thumbnail_url: 'https://i.ytimg.com/vi/abcdefghijk/hqdefault.jpg' },
      { thumbnail_url: raw.thumbnail_url + '?extra' }, { type: 'photo' }, { provider_name: 'Other' }]) {
      expect(checkedCover(clip.url, { ...raw, ...invalid })).toBeUndefined()
    }
  })
  it('only accepts explicitly approved full video links', () => {
    for (const url of ['https://www.youtube.com/watch?v=abcdefghijk', 'https://bad.invalid/watch?v=Q0mJyXbMJaE', 'javascript:noop()']) {
      expect(renderToStaticMarkup(<MusicCover clip={{ url, title: 'X6' }} />)).toBe('')
    }
  })
})
