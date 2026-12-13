import { afterEach, describe, expect, it, vi } from 'vitest'
import { demoPartner, withDemo } from './demoData'
import { asDiscovery, type Partner } from './matchData'
import { catalogDisplay } from './catalogDisplay'

const member = { name: 'Fictional Demo', role: 'artist' as const, partnerId: 'member-' + 'a'.repeat(32),
  feeCents: 150_000, revision: 'r'.repeat(32), service: 'Live · 45 min' }
const viewer = 'v'.repeat(32)
const demo = { viewer, target: 'artist' as const, member }

function fixture(hostname: string, issuedId = member.partnerId, currentViewer = viewer) {
  vi.stubGlobal('window', {})
  vi.stubGlobal('location', { hostname, protocol: 'https:' })
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json({ viewer }, { headers: issuedId ? { 'X-SYNQ-Test-Partners': JSON.stringify({ artist: issuedId }) } : {} }))
    .mockResolvedValueOnce(Response.json({ viewer: currentViewer, members: [member] }))
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}
const load = (rows: Partner[] = []) => withDemo(rows, 'artist', 'en', new AbortController().signal)

describe('sandbox members', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('does not request fixtures outside the disposable origin', async () => {
    const fetcher = fixture('synq.example')
    expect(await load()).toEqual([])
    expect(fetcher).not.toHaveBeenCalled()
  })

  it('never promotes unauthenticated aliases or stale sessions to samples', async () => {
    for (const [id, identity] of [['', viewer], ['member-' + 'b'.repeat(32), viewer], [member.partnerId, 'another']]) {
      fixture('127.0.0.1', id, identity)
      expect(await load()).toEqual([])
    }
  })

  it('only adds an issued ID to the existing results and keeps the original Connect revision', async () => {
    const organic = { id: 'existing' } as Partner
    fixture('127.0.0.1')
    const result = await load([organic])
    expect(result).toHaveLength(2)
    expect(result[0].demo).toEqual(demo)
    expect(result[1]).toBe(organic)
    fixture('127.0.0.1')
    expect(await load(result)).toBe(result)
    const translated = catalogDisplay(result[0], 'ro')
    expect(translated.category).toBe('Artist · set live')
    expect(translated.demo).toEqual(demo)
    expect(translated.pros).not.toEqual(result[0].pros)
    expect(translated.approvedCollaborationEmail).toBeUndefined()
    expect(translated.fit).toBeNull()
  })

  it('never trusts a demo designation from an external data source', () => {
    const row = { ...demoPartner(demo, 'en'), evidence: [{title: 'test', url: 'https://example.org'}] }
    const result = asDiscovery({mode: 'catalog', partners: [row]})
    expect(result.partners).toHaveLength(1)
    expect(result.partners[0].demo).toBeUndefined()
  })
})
