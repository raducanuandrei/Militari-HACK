import { describe, expect, it } from 'vitest'
import { objectives, objectivesFor, targetKeys } from './model'
import { goals } from '../discover/model'

describe('personalized Discover goals', () => {
  it('covers every role pair with two bilingual, stable options', () => {
    for (const role of targetKeys) {
      for (const target of targetKeys) {
        const choices = objectivesFor(role, target)
        expect(choices).toHaveLength(2)
        for (const key of choices) {
          const value = objectives[key]
          expect(value).toMatchObject({ role, target })
          expect(value.label.every(label => label.length > 10)).toBe(true)
          expect(goals.map(([wire]) => wire)).toContain(value.goal)
          expect(key.length).toBeLessThanOrEqual(32)
        }
      }
    }
  })

  it('does not present a headliner goal for brands looking for an artist, or for festivals looking for other roles', () => {
    expect(objectivesFor('festival', 'artist')).toEqual(['build_lineup', 'find_headliner'])
    expect(objectivesFor('brand', 'artist')).toEqual(['event_artists', 'brand_artist_ambassador'])
    expect(objectivesFor('festival', 'creator')).toEqual(['promote_festival', 'sell_festival_tickets'])
  })

  it('matches existing live-appearance precedents for bookings without treating them as product offers', () => {
    expect(objectives.build_lineup.goal).toBe('Expunere')
    expect(objectives.event_artists.goal).toBe('Expunere')
  })
})
