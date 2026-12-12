import { describe, expect, it } from 'vitest'
import { asDiscovery, blankBrief, briefPayload, routeFromHash, secureUrl, skipPartner, invitation, livePayload, interestsByKind, mergedGenres, tidyBrief } from './discoveryModel'

const example = { name: 'Brand', category: 'Sport', website: 'https://example.com', rationale: 'Context real', activation: 'O activare', evidence: [{ title: 'Sursa', url: 'https://example.com/case', detail: 'Caz' }] }

describe('sponsorship discovery adapter', () => {
  it('displays at most five distinct sourced candidates', () => {
    const partners = [example, { ...example, name: ' bRand ' }, ...['B', 'C', 'D', 'E', 'F'].map((name) => ({ ...example, name }))]
    expect(asDiscovery({ mode: 'web', partners }).partners.map((p) => p.name)).toEqual(['Brand', 'B', 'C', 'D', 'E'])
  })
  it('does not pass through fake or unsafe evidence', () => {
    expect(secureUrl('javascript:alert(1)')).toBe('')
    expect(secureUrl('https://user:pw@example.com')).toBe('')
    expect(asDiscovery({ mode: 'catalog', partners: [{ ...example, evidence: [{ title: 'Test', url: 'http://example.com' }] }] }).partners).toEqual([])
  })
  it('distinguishes malformed payloads from zero results', () => {
    expect(() => asDiscovery({ error: 'Request failed' })).toThrow()
    expect(asDiscovery({ mode: 'catalog', partners: [], notice: 'Fără surse' })).toEqual({ mode: 'catalog', partners: [], reserve: [], hasMore: false, notice: 'Fără surse' })
  })
  it('keeps recipient and owner links distinct', () => {
    expect(routeFromHash('#offer=abc_def-123')).toEqual({ name: 'offer', token: 'abc_def-123' })
    expect(routeFromHash('#manage=abc')).toEqual({ name: 'manage', token: 'abc' })
    expect(routeFromHash('#offer=a&manage=b')).toBeNull()
    expect(routeFromHash('#brief')).toBeNull()
  })
  it('allows an unnamed event without overwriting the empty event field or leaking identity', () => {
    const draft = { ...blankBrief, title: '  ', profile: { role: 'creator', name: 'Private' } }
    expect(briefPayload(draft).title).toBe('Eveniment fără nume')
    expect(livePayload(draft).title).toBe('Eveniment fără nume')
    expect(tidyBrief(draft).title).toBe('')
    expect(briefPayload(draft)).not.toHaveProperty('profile')
    expect(livePayload(draft)).not.toHaveProperty('profile')
  })
  it('keeps API placeholders and event-only assumptions out of an untitled collaboration', () => {
    const partner = asDiscovery({ mode: 'catalog', partners: [example] }).partners[0]
    const message = invitation({ ...blankBrief, targetKind: 'creator', city: 'Online' }, partner)
    expect(message).toContain('Online')
    expect(message).not.toMatch(/eveniment|fără nume|\nEchipa /i)
    expect(invitation(blankBrief, partner)).not.toContain(':\n\n')
  })
  it('trims input without mutating the preserved draft', () => {
    const form = { ...blankBrief, title: ' Cursa de seară ', audience: '  Alergători  ' }
    expect(briefPayload(form)).toMatchObject({ title: 'Cursa de seară', audience: 'Alergători' })
    expect(form.title).toBe(' Cursa de seară ')
  })
})

describe('Swipe discovery and contact', () => {
  const candidates = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'].map((name, i) => ({ ...example, id: 'p' + i, name }))
  it('uses the reserve in order and shrinks honestly when there are no more sourced options', () => {
    const deck = asDiscovery({ mode: 'catalog', partners: candidates.slice(0, 5), reserve: [
      { ...example, id: 'p0', name: 'Alias' }, { ...example, name: ' Two ' }, ...candidates.slice(5),
    ] })
    const step = skipPartner(deck, 1)
    expect(step.partners.map(p => p.name)).toEqual(['One','Six','Three','Four','Five'])
    expect(step.reserve.map(p => p.name)).toEqual(['Seven'])
    expect(skipPartner(skipPartner(step, 1), 1).partners.map(p => p.name)).toEqual(['One','Three','Four','Five'])
    expect(deck.partners[1].name).toBe('Two')
  })
  it('deduplicates rejected and visible names across server refills', () => {
    const initial = asDiscovery({ mode: 'catalog', partners: candidates.slice(0,5), hasMore: true })
    const page = asDiscovery({ mode: 'catalog', partners: [...candidates, { ...example, name: ' Tŵo ' }] }, initial.partners)
    expect(page.partners.map(p => p.name)).toEqual(['Six','Seven'])
    const refreshed = skipPartner(initial, 0, page)
    expect(refreshed.partners[0].name).toBe('Six')
    expect(refreshed.reserve[0].name).toBe('Seven')
    expect(refreshed.skipped?.[0].name).toBe('One')
  })
  it('never promotes an arbitrary portrait URL or an invalid score or contact', () => {
    const raw = { ...example, fit: 101, risk: -1, costEur: -1, contactUrl: 'javascript:bad()', imageUrl: 'https://other.invalid/image.jpg' }
    expect(asDiscovery({ mode: 'catalog', partners: [raw] }).partners[0])
      .toMatchObject({ fit: null, risk: null, costEur: null, portrait: undefined, contactUrl: '' })
    expect(asDiscovery({ mode: 'catalog', partners: [{ ...raw, fit: 0, risk: 100 }] }).partners[0])
      .toMatchObject({ fit: 0, risk: 100 })
  })
  it('retains explicit zero, not blank, for the budget and keeps private inputs out of the invitation', () => {
    const brief = { ...blankBrief, title: 'Festival', city: 'Costinești', genre: ' Trap ', eventDate: '2027-07-10', budgetEur: '0', audience: 'secret', contribution: 'secret' }
    expect(briefPayload(brief)).toMatchObject({ budgetEur: 0, genre: 'Trap', eventDate: '2027-07-10' })
    expect(briefPayload(blankBrief)).toMatchObject({ budgetEur: null, eventDate: null })
    const message = invitation(brief, asDiscovery({ mode: 'catalog', partners: [example] }).partners[0])
    expect(message).toContain('Festival · Costinești · 10.07.2027')
    expect(message).not.toContain('secret')
  })
})

describe('Genre selection', () => {
  it('deduplicates accents, spaces and hyphens without splitting multi-word genres', () => {
    expect(mergedGenres(['Trap', 'Hip-hop'], 'trAp / Hip hop, drum and bass; muzica populara'))
      .toEqual(['Trap', 'Hip-hop', 'Drum and bass', 'Muzică populară'])
  })
  it('roundtrips saved selections, accepts the old single text field and keeps type specific to artists', () => {
    const raw = { ...blankBrief, targetKind: 'artist' as const, genre: 'Pop', artistType: 'solo', genres: ['Soul'] }
    const clean = tidyBrief(raw)
    expect(briefPayload(clean)).toMatchObject({ genres: ['Soul','Pop'], genre: 'Soul', artistType: 'solo' })
    expect(briefPayload({ ...raw, targetKind: 'creator' }).artistType).toBe('')
    expect(briefPayload({ ...raw, artistType: 'anything' }).artistType).toBe('')
    expect(briefPayload({ ...blankBrief, genre: 'Hip-hop / Trap' }).genres).toEqual(['Hip-hop', 'Trap'])
  })
  it('keeps research opt-in out of saved briefs and catalog requests', () => {
    const raw = { ...blankBrief, webResearch: true }
    expect(tidyBrief(raw)).not.toHaveProperty('webResearch')
    expect(briefPayload(raw)).not.toHaveProperty('webResearch')
  })
})

describe('Partner types and outreach', () => {
  it('uses sector options for sponsors, content themes for creators and genres for artists', () => {
    expect(interestsByKind.brand).toContain('Hidratare')
    expect(interestsByKind.brand).not.toContain('Trap')
    expect(interestsByKind.creator).toContain('Video')
    expect(interestsByKind.creator).not.toContain('Hidratare')
    expect(interestsByKind.artist).toContain('Trap')
    expect(interestsByKind.artist).not.toContain('Retail alimentar')
    expect(mergedGenres(['Plăți'], 'plati; bauturi')).toEqual(['Plăți','Băuturi'])
  })
  it('keeps pitch content specific to the recipient, not a quoted evidence title or budget', () => {
    const brief = { ...blankBrief, title: 'ing', budgetEur:'12345', city:'Cluj' }
    const partner = asDiscovery({ mode:'catalog', partners:[{ ...example, category:'Apă și hidratare' }] }).partners[0]
    const message = invitation(brief, partner)
    expect(message).toContain('punct de hidratare')
    expect(message).toContain('ing · Cluj')
    expect(message).not.toContain('Sursa')
    expect(message).not.toContain('12345')
    expect(invitation({ ...brief, targetKind:'artist', artistType:'dj' }, partner)).toContain('set DJ')
    expect(invitation({ ...brief, targetKind:'creator' }, partner)).toContain('material despre proiect')
  })
})

describe('Separate live partner discovery', () => {
  const entity = (qid: string) => ({
    ...example, id: 'wd-' + qid, name: qid, fit: 100, risk: 0, costEur: 1,
    evidence: [{ title: 'Wikidata', url: 'https://www.wikidata.org/wiki/' + qid, detail: 'Profil public' }],
  })
  it('only accepts corroborating QIDs and ignores unsupported score, fee and media fields', () => {
    const data = asDiscovery({ mode:'live', hasMore:true, partners:[
      { ...entity('Q12349'), portraitId:'artist-inna' },
      { ...entity('Q2'), id:'wd-Q3' },
      { ...entity('Q4'), imageUrl:'https://example.org/image.jpeg' },
      { ...entity('Q5'), evidence:example.evidence },
    ] })
    expect(data.mode).toBe('live')
    expect(data.hasMore).toBe(false)
    expect(data.partners.map(p => p.name)).toEqual(['Q12349', 'Q4'])
    expect(data.partners[0]).toMatchObject({ live:true, fit:null, risk:null, costEur:null, portrait:{ url:'/partner-portraits/artist-inna.jpg' } })
    expect(data.partners[1].portrait).toBeUndefined()
  })
  it('limits live candidates to five plus three in reserve, without silent catalog refill', () => {
    const data = asDiscovery({ mode:'live', hasMore:true, partners:Array.from({ length:10 }, (_,i) => entity('Q' + (i + 1))) })
    expect(data.partners).toHaveLength(5)
    expect(data.reserve).toHaveLength(3)
    expect(skipPartner(data, 0).partners[0].id).toBe('wd-Q6')
    expect(data.hasMore).toBe(false)
  })
  it('keeps internal notes and terms out of live requests', () => {
    const req = livePayload({ ...blankBrief, title:'Festival', audience:'secret', contribution:'secret', eventDate:'2027-07-10', budgetEur:'123', genre:'Telecom' })
    expect(req).toMatchObject({ title:'Festival', market:'RO', webResearch:true, genres:['Telecom'] })
    for (const key of ['budgetEur','eventDate','contribution','audience']) expect(req).not.toHaveProperty(key)
  })
  it('only adds an allowlisted market to LIVE and preserves the event city', () => {
    const brief = { ...blankBrief, title:'Festival', city:'Cluj-Napoca' }
    expect(livePayload(brief, 'GB')).toMatchObject({ city:'Cluj-Napoca', market:'GB' })
    expect(briefPayload(brief)).not.toHaveProperty('market')
    for (const bad of ['UK', 'fr', 'Antarctica', '__proto__', 'GB FR', null, ['GB']]) {
      expect(() => livePayload(brief, bad)).toThrow('Unsupported live market')
    }
  })
})

describe('Commons thumbnails on sourced LIVE cards', () => {
  const media = {
    title: 'Portret Iași.jpg', artist: 'Exemplu', license: 'CC BY-SA 4.0',
    thumbnailUrl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/af/Portret_Ia%C8%99i.jpg/500px-Portret_Ia%C8%99i.jpg',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Portret_Ia%C8%99i.jpg',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
  }
  function portrait(overrides = {}, mode = 'live', extra = {}) {
    const row = { ...example, id:'wd-Q12349', evidence:[{ title:'Profil', url:'https://www.wikidata.org/wiki/Q12349' }], media:{ ...media, ...overrides }, ...extra }
    return asDiscovery({ mode, partners:[row] }).partners[0].portrait
  }
  it('only uses attributed Commons media on live cards without a local portrait', () => {
    expect(portrait()).toMatchObject({ url:media.thumbnailUrl, commons:{ artist:media.artist, title:media.title, licenseUrl:media.licenseUrl } })
    expect(portrait({}, 'live', { portraitId:'artist-inna' })?.url).toBe('/partner-portraits/artist-inna.jpg')
    expect(portrait({}, 'catalog')).toBeUndefined()
    expect(portrait({}, 'web')).toBeUndefined()
  })
  it('allows PNG logo previews of SVG files, never inline SVG', () => {
    const sample = { title:'Mark.svg', sourceUrl:'https://commons.wikimedia.org/wiki/File:Mark.svg', license:'CC0 1.0',
      licenseUrl:'https://creativecommons.org/publicdomain/zero/1.0/', thumbnailUrl:'https://upload.wikimedia.org/wikipedia/commons/thumb/b/ba/Mark.svg/500px-Mark.svg.png' }
    expect(portrait(sample, 'live', { targetKind:'brand' })?.logo).toBe(true)
    expect(portrait({ ...sample, thumbnailUrl:sample.thumbnailUrl.slice(0,-4) })).toBeUndefined()
  })
  it('rejects missing credits, inconsistent URLs, unsupported licenses and malformed filenames', () => {
    for (const bad of [
      { artist:'' }, { artist:'<b>HTML</b>' }, { title:'Another.jpg' }, { license:'CC BY-NC 4.0' }, { license:'CC BY 4.0' },
      { licenseUrl:'https://example.com' }, { sourceUrl:media.sourceUrl + '?q=1' }, { sourceUrl:media.sourceUrl.replace('commons.', 'evil.') },
      ...['http://example.org','https://upload.wikimedia.org.evil.org/logo.jpg',media.thumbnailUrl + '?x',
        media.thumbnailUrl.replace('500px', '5000px'), media.thumbnailUrl.replace('500px-', '500px-%2F'),
        media.thumbnailUrl.replace('500px-', '500px-%Z'), media.thumbnailUrl.replace('org/', 'org@other.test/'),
      ].map(thumbnailUrl => ({ thumbnailUrl })),
    ]) expect(portrait(bad)).toBeUndefined()
  })
})
