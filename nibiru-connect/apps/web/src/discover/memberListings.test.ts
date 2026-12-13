import { afterEach, describe, expect, it, vi } from 'vitest'
import { memberDirectory } from './memberListings'

const viewer = 'a'.repeat(64)
const active = {
  partnerId: 'member-' + 'b'.repeat(32), name: 'Sample Demo', role: 'artist', revision: 'r'.repeat(32),
}
function directory(hostname: string, resultViewer: unknown, members: unknown[]) {
  vi.stubGlobal('window', {})
  vi.stubGlobal('location', { hostname, protocol: 'https:' })
  vi.stubGlobal('fetch', vi.fn()
    .mockResolvedValueOnce(Response.json({ viewer }, { headers: {
      'X-SYNQ-Test-Partners': JSON.stringify({ artist: active.partnerId }),
    } }))
    .mockResolvedValueOnce(Response.json({ viewer: resultViewer, members })))
  return memberDirectory()
}
describe('Connect routing', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('only accepts active members with a current revision and the same session', async () => {
    const source = await directory('synq.example', viewer, [
      active, { ...active, revision: null }, { ...active, partnerId: 'artist-delia' },
      { ...active, partnerId: 'wd-Q32' }, { ...active, role: 'brand' }, null,
    ])
    expect(await source.search('Sample', 'artist')).toEqual([{ ...active, sandbox: false }])
    const stale = await directory('synq.example', null, [active])
    await expect(stale.search('Sample')).rejects.toThrow('Session changed')
  })

  it('marks only issued fixture IDs, not matching names or supplied flags', async () => {
    const other = { ...active, partnerId: 'member-' + 'c'.repeat(32), sandbox: true }
    const source = await directory('127.0.0.1', viewer, [active, other])
    const results = await source.search('Demo')
    expect(results.map(entry => entry.sandbox)).toEqual([true, false])
  })
})
