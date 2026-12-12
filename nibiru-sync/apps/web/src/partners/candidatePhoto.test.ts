import { describe, expect, it } from 'vitest'
import { candidatePhoto, candidateQuery } from './candidatePhoto'

const artist = { live: true as const, id: 'wd-Q123', name: 'Alex Artist',
  evidence: [{ title: 'Wikidata', detail: '', url: 'https://www.wikidata.org/wiki/Q123' }] }
const tags = {
  License: 'cc-by-3.0', LicenseShortName: 'CC BY 3.0', LicenseUrl: 'https://creativecommons.org/licenses/by/3.0',
  Artist: '<a href="https://invalid.invalid/">Author</a>', Categories: 'Singers from Romania', Restrictions: '',
}
function fixture(title = 'Alex Artist', meta = {}, info = {}) {
  const name = title.replaceAll(' ', '_') + '.jpg'
  return { query: { pages: [{ ns: 6, title: 'File:' + title + '.jpg', imagerepository: 'local', badfile: false, imageinfo: [{
    thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7f/' + name + '/500px-' + name + '?utm_content=thumbnail',
    descriptionurl: 'https://commons.wikimedia.org/wiki/File:' + name, mime: 'image/jpeg', thumbmime: 'image/jpeg',
    extmetadata: Object.fromEntries(Object.entries({ ...tags, ...meta }).map(([key, value]) => [key, { value }])), ...info,
  }] }] } }
}
describe('Unverified image suggestions never become identity evidence', () => {
  it('only searches public names backed by the returned QID and never uses brief or arbitrary queries', () => {
    const url = new URL(candidateQuery(artist)!)
    expect(url.origin).toBe('https://commons.wikimedia.org')
    expect(url.searchParams.get('gsrsearch')).toBe('intitle:"Alex Artist"')
    expect(url.searchParams.get('origin')).toBe('*')
    expect(url.searchParams.get('gsrlimit')).toBe('3')
    for (const bad of [{ live: undefined }, { evidence: [] }, { id: 'wd-Q72' }, { name: 'Alex" OR artist' },
      { name: 'https://invalid.invalid' }, { name: 'Jo' }]) expect(candidateQuery({ ...artist, ...bad })).toBeUndefined()
  })
  it('retains the file, linked credit and license while removing all third-party markup', () => {
    const photo = candidatePhoto(fixture(), artist.name)
    expect(photo?.url).toBe('https://upload.wikimedia.org/wikipedia/commons/thumb/7/7f/Alex_Artist.jpg/500px-Alex_Artist.jpg')
    expect(photo?.creditUrl).toBe('https://commons.wikimedia.org/wiki/File:Alex_Artist.jpg')
    expect(photo?.commons).toMatchObject({ license: 'CC BY 3.0', artist: 'Author', title: 'Alex Artist.jpg' })
    expect(JSON.stringify(photo)).not.toContain('invalid.invalid')
  })
  it('rejects near matches, unsupported usage, ambiguous one-word names, missing music context and mismatched hosts', () => {
    for (const bad of [fixture('Alex Artistry'), fixture('Alex Artist logo'), fixture('Alex Artist', { Categories: 'Politicians' }),
      fixture(undefined, { Restrictions: 'Privacy' }), fixture(undefined, { Attribution: 'Another' }),
      fixture(undefined, { License: 'cc-by-nc' }), fixture(undefined, { Artist: '<script>bad()</script>' }),
      fixture(undefined, {}, { thumburl: 'https://example.com/image.jpg' }),
      fixture(undefined, {}, { descriptionurl: 'https://commons.wikimedia.org/wiki/File:Unrelated.jpg' }),
      { query: { pages: [] } }, { warnings: {}, ...fixture() }]) {
      expect(candidatePhoto(bad, artist.name)).toBeUndefined()
    }
    expect(candidatePhoto(fixture('Nane Avetisyan'), 'Nane')).toBeUndefined()
  })
})
