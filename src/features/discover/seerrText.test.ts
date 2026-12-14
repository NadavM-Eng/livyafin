// A Seerr item's card words, the same for Discover's cards and the main search's Discover results.
import { describe, expect, it } from 'vitest'
import type { DiscoverItem } from '../../api/seerr'
import { discoverCardProps } from './seerrText'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}:${JSON.stringify(o)}` : key)
const item = (over: Partial<DiscoverItem>): DiscoverItem => ({
  id: 7,
  type: 'movie',
  title: 'Harbor Lights',
  subtitle: null,
  overview: null,
  availability: 'PENDING',
  releaseDate: '2024-03-14',
  posterUrl: 'https://image.tmdb.org/t/p/w500/a.jpg',
  backdropUrl: null,
  logoUrl: null,
  jellyfinItemId: null,
  ...over,
})

describe('discoverCardProps', () => {
  it('gives the title, the year, the type chip and the availability badge with its name', () => {
    expect(discoverCardProps(item({}), t)).toEqual({
      title: 'Harbor Lights',
      subtitle: '2024',
      posterSrc: 'https://image.tmdb.org/t/p/w500/a.jpg',
      mediaType: 'movie',
      typeLabel: 'movies:{"count":1}',
      availability: 'asked',
      availabilityLabel: expect.any(String),
    })
  })

  it('leaves the year empty when unknown, and an unknown kind without a chip', () => {
    const p = discoverCardProps(item({ type: 'unknown', releaseDate: null, availability: 'UNKNOWN' }), t)
    expect([p.subtitle, p.typeLabel, p.availability, p.availabilityLabel]).toEqual(['', null, null, undefined])
  })
})
