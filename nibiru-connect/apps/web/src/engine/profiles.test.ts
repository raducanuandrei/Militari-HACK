import { it, expect } from 'vitest'
import { profiles, roles, rosterFor } from '../data/demo/profiles'
import { runWindTunnel } from './windTunnel'

it('separă exemplele și momentele în funcție de profil', () => {
  expect(new Set(roles.map((role) => profiles[role].text)).size).toBe(3)
  for (const role of roles) {
    const data = rosterFor(role)
    expect(runWindTunnel(profiles[role].example.brief, data).eligibleCount).toBeGreaterThan(0)
    if (role === 'Artist') expect(data.moments.every((m) => m.talentId === 't-vlad-noir')).toBe(true)
    if (role === 'Festival') expect(data.moments.every((m) => m.eventName === 'Nocturne Sessions')).toBe(true)
  }
})
