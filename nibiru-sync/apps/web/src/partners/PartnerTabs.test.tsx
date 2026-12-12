import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { LocaleProvider } from '../i18n/locale'
import { ConnectView, PartnerTabs, ProfileView } from './PartnerTabs'

describe('Partner tabs', () => {
  it.each(['discover', 'connect', 'profile'] as const)('has one current link for %s', current => {
    const html = renderToStaticMarkup(<PartnerTabs current={current} />)
    expect(html.match(/aria-current="page"/g)).toHaveLength(1)
    expect(html).toContain('href="#' + current + '" aria-current="page"')
    expect(html.match(/<svg/g)).toHaveLength(3)
  })
  it('only includes watch alerts for authenticated accounts', () => {
    for (const authenticated of [false, true]) {
      const html = renderToStaticMarkup(<ConnectView authenticated={authenticated} resume="Revino" />)
      expect(html.includes('nb-watch-inbox')).toBe(authenticated)
      expect(html).toContain('href="#discover"')
      expect(html.includes('Actualizează ofertele')).toBe(authenticated)
    }
  })
  it('does not imply a private inbox is connected on public pages', () => {
    const html = renderToStaticMarkup(<ConnectView authenticated={false} resume="Revino" />)
    expect(html).toContain('Ofertele private nu sunt disponibile')
    expect(html).not.toMatch(/mailto:|<form|<input|Ofertele tale/)
  })
  it('keeps role cards separate from partner search and offers a skip', () => {
    const html = renderToStaticMarkup(<ProfileView profile={null} onSave={() => {}} onSkip={() => {}} resume="Revino" welcome showMail={false} />)
    for (const role of ['Brand', 'Artist', 'Creator']) expect(html).toContain('>' + role + '<')
    expect(html).toContain('Continuă fără profil')
    expect(html).not.toMatch(/name="target"|checked|<form|Conexiune e-mail/)
  })
  it('shows the saved identity without changing filters or injecting markup', () => {
    const profile = { role: 'creator' as const, name: '<img src=x>', category: 'Sport și fitness', goal: 'Expunere' }
    for (const showMail of [true, false]) {
      const html = renderToStaticMarkup(<ProfileView profile={profile} onSave={() => {}} onSkip={() => {}} resume="Revino" welcome={false} showMail={showMail} />)
      expect(html).toContain('Sport și fitness')
      expect(html).toContain('Editează profilul')
      expect(html).toContain('&lt;img src=x&gt;')
      expect(html.includes('Conexiune e-mail')).toBe(showMail)
      expect(html).not.toContain('name="target"')
    }
  })
})

describe('English preview', () => {
  it('localizes navigation and profile display without translating names or route IDs', () => {
    const profile = { role: 'brand' as const, name: 'Clienți noi', category: 'Sport și fitness', goal: 'Expunere' }
    const html = renderToStaticMarkup(<LocaleProvider initialLocale="en">
      <PartnerTabs current="profile"/>
      <ProfileView profile={profile} onSave={() => {}} onSkip={() => {}} resume="Resume" welcome={false} showMail={false}/>
    </LocaleProvider>)
    expect(html).toContain('aria-label="Main navigation"')
    expect(html).toContain('href="#profile" aria-current="page"')
    expect(html).toContain('>Profile<')
    expect(html).toContain('Sports &amp; fitness')
    expect(html).toContain('Brand awareness')
    expect(html).toContain('>Clienți noi<')
    expect(html).toContain('Edit profile')
  })
})
