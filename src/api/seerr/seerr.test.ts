import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { qk } from '../queryKeys'
import { decodeFilter, discoverQuery, encodeFilter, nextSort, toggleFilterValue, filterOptionsFor } from './filter'
import { jellyfinIdOf, mergeCredits, pictureAt, type DiscoverItem } from './items'
import { invalidateSeerr } from './queries'
import { canRequestMovies, canRequestTv, hasPermission, requestFlags, SeerrPermission as P } from './permissions'
import { availabilityFrom, canUserCancelRequest, primaryButton, requestServerId, requestToCancel, seriesAvailability } from './status'
import type { MediaRequest, TvDetails } from './types'

const user = (permissions: number, id = 7) => ({ id, permissions })

describe('permissions', () => {
  it('null permissions never grant', () => {
    expect(hasPermission({ permissions: null }, 'REQUEST')).toBe(false)
    expect(hasPermission(null, 'REQUEST')).toBe(false)
  })
  it('admin grants everything', () => {
    expect(hasPermission(user(P.ADMIN), 'REQUEST_ADVANCED')).toBe(true)
    expect(canRequestMovies(user(P.ADMIN))).toBe(true)
  })
  it('parents grant children (recursively)', () => {
    expect(hasPermission(user(P.REQUEST), 'REQUEST_MOVIE')).toBe(true)
    expect(hasPermission(user(P.REQUEST), 'REQUEST_TV')).toBe(true)
    expect(hasPermission(user(P.MANAGE_REQUESTS), 'REQUEST_ADVANCED')).toBe(true)
    expect(hasPermission(user(P.REQUEST_4K), 'REQUEST_4K_TV')).toBe(true)
    // a child does not grant its parent
    expect(hasPermission(user(P.REQUEST_MOVIE), 'REQUEST')).toBe(false)
  })
  it('own bit only', () => {
    const u = user(P.REQUEST_MOVIE)
    expect(canRequestMovies(u)).toBe(true)
    expect(canRequestTv(u)).toBe(false)
    expect(canRequestTv(user(P.REQUEST_4K_TV))).toBe(true)
  })
  it('4K flags need the server setting', () => {
    const u = user(P.REQUEST | P.REQUEST_4K)
    expect(requestFlags(u, { movie4kEnabled: false, series4kEnabled: true })).toEqual({
      requestMovieEnabled: true,
      request4kMovieEnabled: false,
      requestTvEnabled: true,
      request4kTvEnabled: true,
    })
  })
})

describe('availability and badges', () => {
  it('maps status numbers', () => {
    expect(availabilityFrom(1)).toBe('UNKNOWN')
    expect(availabilityFrom(4)).toBe('PARTIALLY_AVAILABLE')
    expect(availabilityFrom(7)).toBe('DELETED')
    expect(availabilityFrom(undefined)).toBe('UNKNOWN')
    expect(availabilityFrom(42)).toBe('UNKNOWN')
  })
  it('primary button state machine', () => {
    expect(primaryButton('UNKNOWN', false)).toEqual({
      kind: 'request',
      enabled: false,
      showPartialRequest: false,
    })
    expect(primaryButton('UNKNOWN', true).enabled).toBe(true)
    expect(primaryButton('PROCESSING', false)).toEqual({
      kind: 'pending',
      enabled: true,
      showPartialRequest: false,
    })
    expect(primaryButton('PARTIALLY_AVAILABLE', false)).toEqual({
      kind: 'goTo',
      enabled: true,
      showPartialRequest: true,
    })
    expect(primaryButton('AVAILABLE', false).showPartialRequest).toBe(false)
    // gone from the library: Request again (as Seerr's own page), Pending while someone's request is open
    expect(primaryButton('DELETED', true)).toEqual({ kind: 'request', enabled: true, showPartialRequest: false })
    expect(primaryButton('DELETED', false).enabled).toBe(false)
    expect(primaryButton('DELETED', true, true).kind).toBe('pending')
    expect(primaryButton('BLOCKLISTED', true).kind).toBe('blocklisted')
  })
})

const req = (id: number, status: number, by: number, extra: Partial<MediaRequest> = {}): MediaRequest => ({
  id,
  status,
  requestedBy: { id: by },
  ...extra,
})

describe('cancel rules', () => {
  it('manager can cancel any request', () => {
    expect(canUserCancelRequest(user(P.MANAGE_REQUESTS), [req(1, 2, 99)])).toBe(true)
    expect(canUserCancelRequest(user(P.MANAGE_REQUESTS), [])).toBe(false)
  })
  it('requester can cancel own unapproved request only', () => {
    expect(canUserCancelRequest(user(P.REQUEST), [req(1, 1, 7)])).toBe(true)
    expect(canUserCancelRequest(user(P.REQUEST), [req(1, 2, 7)])).toBe(false)
    expect(canUserCancelRequest(user(P.REQUEST), [req(1, 1, 8)])).toBe(false)
    expect(canUserCancelRequest(user(0), [req(1, 1, 7)])).toBe(false)
  })
  it('cancels the own request, not the first one', () => {
    const list = [req(1, 1, 99), req(2, 1, 7)]
    expect(requestToCancel(user(P.REQUEST), list)?.id).toBe(2)
    expect(requestToCancel(user(P.MANAGE_REQUESTS, 5), list)?.id).toBe(1)
    expect(requestToCancel(user(P.REQUEST), [req(1, 1, 99)])).toBeNull()
  })
  it('server id rule', () => {
    expect(requestServerId(null, null, true, 1, 2)).toBeNull()
    expect(requestServerId(3, null, false, 1, 2)).toBe(1)
    expect(requestServerId(null, '/tv', true, 1, 2)).toBe(2)
  })
})

function tv(over: Partial<TvDetails> = {}): TvDetails {
  return {
    id: 100,
    name: 'Show',
    seasons: [
      { seasonNumber: 0, name: 'Specials', episodeCount: 2 },
      { seasonNumber: 1, episodeCount: 10, status: 5 },
      { seasonNumber: 2, episodeCount: 10 },
      { seasonNumber: 3, episodeCount: 8 },
    ],
    ...over,
  }
}

describe('series availability', () => {
  it('series availability from own requests when unknown', () => {
    expect(seriesAvailability(tv({ mediaInfo: { status: 1, requests: [req(1, 1, 7)] } }), 7)).toBe('PENDING')
    expect(seriesAvailability(tv({ mediaInfo: { status: 1, requests: [req(1, 2, 7)] } }), 7)).toBe('PROCESSING')
    expect(seriesAvailability(tv({ mediaInfo: { status: 1, requests: [req(1, 1, 8)] } }), 7)).toBe('UNKNOWN')
    expect(seriesAvailability(tv({ mediaInfo: { status: 4 } }), 7)).toBe('PARTIALLY_AVAILABLE')
  })
})

describe('items', () => {
  it('jellyfin id prefers a valid 4K id', () => {
    const a = 'a'.repeat(32)
    const b = 'B'.repeat(8) + '-' + 'b'.repeat(4) + '-' + 'b'.repeat(4) + '-' + 'b'.repeat(4) + '-' + 'b'.repeat(12)
    expect(jellyfinIdOf({ jellyfinMediaId: a, jellyfinMediaId4k: b })).toBe('b'.repeat(32))
    expect(jellyfinIdOf({ jellyfinMediaId: a, jellyfinMediaId4k: 'junk' })).toBe(a)
    expect(jellyfinIdOf({})).toBeNull()
  })
  it('merges credits: dedupe by id, date desc, undated last', () => {
    const mk = (id: number, releaseDate: string | null): DiscoverItem => ({
      id,
      type: 'movie',
      title: String(id),
      subtitle: null,
      overview: null,
      availability: 'UNKNOWN',
      releaseDate,
      posterUrl: null,
      backdropUrl: null,
      logoUrl: null,
      jellyfinItemId: null,
    })
    const out = mergeCredits([mk(1, '2001-01-01'), mk(2, null), mk(3, '2020-05-01'), mk(1, '1990-01-01')])
    expect(out.map((i) => i.id)).toEqual([3, 1, 2])
  })
})

describe('filters', () => {
  it('builds discover queries', () => {
    expect(
      discoverQuery(
        {
          genreIds: [1, 2],
          networkIds: [8],
          voteAverageGte: 7,
          certification: ['PG', 'R'],
          status: [0, 3],
        },
        { sort: 'RELEASE_DATE', direction: 'asc' },
        true,
        2,
      ),
    ).toEqual({
      page: 2,
      genre: '1,2',
      sortBy: 'first_air_date.asc',
      voteAverageGte: 7,
      watchRegion: 'US',
      watchProviders: '8',
      status: '0|3',
      certification: 'PG|R',
      certificationCountry: 'US',
      certificationMode: 'exact',
    })
    expect(discoverQuery({ status: [1] }, { sort: 'RELEASE_DATE', direction: 'desc' }, false, 1)).toEqual({
      page: 1,
      sortBy: 'release_date.desc',
    })
  })
  it('sort picking flips the same option', () => {
    expect(nextSort({ sort: 'POPULARITY', direction: 'desc' }, 'POPULARITY')).toEqual({ sort: 'POPULARITY', direction: 'asc' })
    expect(nextSort({ sort: 'POPULARITY', direction: 'asc' }, 'TMDB_VOTE')).toEqual({ sort: 'TMDB_VOTE', direction: 'asc' })
  })
  it('toggles values; empty lists become null; rating is single', () => {
    let f = toggleFilterValue({}, 'genres', 5)
    expect(f.genreIds).toEqual([5])
    f = toggleFilterValue(f, 'genres', 5)
    expect(f.genreIds).toBeNull()
    f = toggleFilterValue(f, 'rating', 6)
    expect(f.voteAverageGte).toBe(6)
    expect(toggleFilterValue(f, 'rating', 8).voteAverageGte).toBe(8)
    // Re-picking the same rating keeps it (upstream sets the value; only "Remove" clears it).
    expect(toggleFilterValue(f, 'rating', 6).voteAverageGte).toBe(6)
  })
  it('entry-point filters are not offered', () => {
    expect(filterOptionsFor('DISCOVER_TV', { genreIds: [1] }).map((o) => o.kind)).toEqual([
      'studios',
      'rating',
      'certification',
      'status',
    ])
    expect(filterOptionsFor('TRENDING', {})).toEqual([])
  })
  it('round-trips the URL encoding', () => {
    const f = {
      genreIds: [18, 35],
      voteAverageGte: 7,
      certification: ['PG-13'],
      status: [2],
    }
    expect(decodeFilter(encodeFilter(f))).toEqual(f)
    expect(encodeFilter({})).toBeNull()
  })
  it('ignores malformed or empty URL filter values', () => {
    expect(decodeFilter('c:%E0')).toEqual({})
    expect(decodeFilter('g:')).toEqual({})
    expect(decodeFilter('r:')).toEqual({})
    expect(decodeFilter('r:abc~n:x.3')).toEqual({ networkIds: [3] })
    expect(decodeFilter('c:PG%E0.R')).toEqual({ certification: ['R'] })
  })
})

describe('invalidateSeerr', () => {
  it('reads every list and the quota again, and of the titles only the one pressed (narrowest keys)', async () => {
    const client = new QueryClient()
    const key = (...parts: (string | number)[]) => qk('seerr', 42, 'http://jf', false, ...parts)
    const keys = [key('myRequests'), key('quota'), key('row', 'TRENDING'), key('movie', 1), key('movie', 2), key('tv', 1), key('movie', 2, 'similar')]
    for (const k of keys) client.setQueryData(k, {})
    await invalidateSeerr(client, { type: 'movie', id: 1 })
    expect(keys.map((k) => client.getQueryState(k)?.isInvalidated)).toEqual([true, true, true, true, false, false, true])
  })
})

describe('pictureAt', () => {
  const tmdb = (size: string) => `https://image.tmdb.org/t/p/${size}/abc.jpg`
  it('asks TMDB for the smallest of its widths that covers the drawn width, never above the list’s w500', () => {
    // jsdom: device pixel ratio 1, interface scale 1
    expect(pictureAt(tmdb('w500'), 40)).toBe(tmdb('w92'))
    expect(pictureAt(tmdb('w500'), 115)).toBe(tmdb('w154'))
    expect(pictureAt(tmdb('w500'), 400)).toBe(tmdb('w500'))
    expect(pictureAt(tmdb('w500'), 2000)).toBe(tmdb('w500'))
  })
  it('gives a genre card the plain backdrop at its width, and leaves other pictures alone', () => {
    expect(pictureAt(tmdb('w1280_and_h720_multi_faces'), 213)).toBe(tmdb('w300'))
    expect(pictureAt(tmdb('w1920_and_h1080_multi_faces'), 213)).toBe(tmdb('w1920_and_h1080_multi_faces'))
    expect(pictureAt(null, 40)).toBeNull()
  })
  it('asks Jellyfin for a smaller height only, never a larger one', () => {
    expect(pictureAt('http://jf/Items/1/Images/Primary?fillHeight=352&quality=90', 40)).toBe('http://jf/Items/1/Images/Primary?fillHeight=64&quality=90')
    expect(pictureAt('http://jf/Items/1/Images/Primary?fillHeight=64', 400)).toBe('http://jf/Items/1/Images/Primary?fillHeight=64')
  })
})
