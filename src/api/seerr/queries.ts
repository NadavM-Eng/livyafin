/**
 * TanStack Query hooks for the Seerr screens (the data side of SeerrDiscoverViewModel,
 * DiscoverRequestViewModel, SeerrRequestsViewModel, DiscoverMovieViewModel, DiscoverSeriesViewModel,
 * DiscoverPersonViewModel and FilterOptionCache). Keys: qk('seerr', seerrUserId, jellyfinBaseUrl, cacheImages, ...).
 */
import { keepPreviousData, useInfiniteQuery, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { formatBytes } from '../../lib/format'
import { qk } from '../queryKeys'
import { useSession } from '../session'
import { isAuthError } from './client'
import { seerrApi } from './endpoints'
import { seerrRead } from './libraryCheck'
import {
  discoverQuery,
  MOVIE_CERTIFICATIONS,
  TV_CERTIFICATIONS,
  TV_SHOW_STATUSES,
  type DiscoverFilter,
  type DiscoverFilterKind,
  type DiscoverRequestType,
  type DiscoverSortAndDirection,
} from './filter'
import {
  createImageUrl,
  fromCredit,
  fromMovie,
  fromSearch,
  fromTitle,
  fromTv,
  mergeCredits,
  type DiscoverItem,
  type ImageContext,
} from './items'
import { hasPermission } from './permissions'
import { useSeerrSession, verifySeerrSession } from './session'
import type { MediaInfo, MediaRequest, MovieDetails, SeerrQuota, SeerrUser, ServiceDetails, ServiceServer, TvDetails } from './types'

/** Runs a Seerr call; a 401/403 re-checks the session (which may flip the UI to "sign in again"). */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (e) {
    if (isAuthError(e)) void verifySeerrSession()
    throw e
  }
}

export function useSeerrImageContext(): ImageContext {
  const session = useSession()
  const { settings } = useSeerrSession()
  const jellyfinBaseUrl = session?.api.basePath ?? null
  return useMemo(() => ({ jellyfinBaseUrl, settings }), [jellyfinBaseUrl, settings])
}

/**
 * Query-key prefix of everything Seerr for the signed-in Seerr user. Cached items carry finished image and
 * Jellyfin URLs, so what they are built from (`useSeerrImageContext`: the Jellyfin base URL and Seerr's
 * `cacheImages`) is part of the key too.
 */
export function useSeerrKey(): (...parts: unknown[]) => readonly unknown[] {
  const { user, settings } = useSeerrSession()
  const session = useSession()
  const id = user?.id ?? null
  const base = session?.api.basePath ?? null
  const cache = !!settings?.cacheImages
  return useMemo(
    () =>
      (...parts: unknown[]) =>
        qk('seerr', id, base, cache, ...(parts as never[])),
    [id, base, cache],
  )
}

/** Where a Seerr key's own parts start: [server, user, 'seerr', Seerr user, Jellyfin base, cacheImages, ...parts]. */
const OWN_PARTS = 6

/**
 * After a request, a cancel or an Undo of `title`: every Seerr list (rows, searches, the requests, the quota) is read
 * again, but of the titles' own details only that one; no other title's status changed (CLAUDE.md: the narrowest keys).
 */
export function invalidateSeerr(client: QueryClient, title: { type: 'movie' | 'tv'; id: number }) {
  return client.invalidateQueries({
    queryKey: qk('seerr'),
    predicate: (q) => {
      const [kind, id, ...more] = q.queryKey.slice(OWN_PARTS)
      const otherTitle = (kind === 'movie' || kind === 'tv') && typeof id === 'number' && more.length === 0 && !(kind === title.type && id === title.id)
      return !otherTitle
    },
  })
}

/** One page of a Discover list (`SeerrService` trending / discover / upcoming): its cards, the total and the page. */
async function discoverPage(
  ctx: ImageContext,
  type: DiscoverRequestType,
  filter: DiscoverFilter,
  sort: DiscoverSortAndDirection | null,
  page: number,
  signal: AbortSignal,
): Promise<PagerPage> {
  const of = <T,>(r: { results?: T[]; totalResults?: number }, map: (x: T) => DiscoverItem): PagerPage => ({ items: (r.results ?? []).map(map), total: r.totalResults ?? 0, page })
  switch (type) {
    case 'DISCOVER_MOVIES':
      return of(await seerrRead.discoverMovies(discoverQuery(filter, sort, false, page), { signal }), (x) => fromMovie(ctx, x))
    case 'DISCOVER_TV':
      return of(await seerrRead.discoverTv(discoverQuery(filter, sort, true, page), { signal }), (x) => fromTv(ctx, x))
    case 'TRENDING':
      return of(await seerrRead.trending(page, { signal }), (x) => fromSearch(ctx, x))
    case 'UPCOMING_MOVIES':
      return of(await seerrRead.upcomingMovies(page, { signal }), (x) => fromMovie(ctx, x))
    case 'UPCOMING_TV':
      return of(await seerrRead.upcomingTv(page, { signal }), (x) => fromTv(ctx, x))
  }
}

/** One Discover-tab row: page 1 of its list, unfiltered (the same call the list's own page makes first). */
export function useDiscoverRow(kind: DiscoverRequestType) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  return useQuery({
    queryKey: key('row', kind),
    enabled: active,
    staleTime: 5 * 60_000,
    queryFn: ({ signal }) => guard(async () => (await discoverPage(ctx, kind, {}, null, 1, signal)).items),
  })
}

export interface DiscoverGenre {
  id: number
  name: string
  imageUrl: string | null
}

/** Genre slider rows; each genre gets one random backdrop (1280x720) at load. */
export function useGenreSlider(type: 'movie' | 'tv') {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  return useQuery({
    queryKey: key('genres', type),
    enabled: active,
    staleTime: 30 * 60_000,
    queryFn: ({ signal }) =>
      guard(async (): Promise<DiscoverGenre[]> => {
        const list = type === 'movie' ? await seerrApi.genreSliderMovie({ signal }) : await seerrApi.genreSliderTv({ signal })
        return list
          .filter((g): g is { id: number; name: string; backdrops?: string[] } => g.id != null && g.name != null)
          .map((g) => {
            const b = g.backdrops?.length ? g.backdrops[Math.floor(Math.random() * g.backdrops.length)] : null
            return {
              id: g.id,
              name: g.name,
              imageUrl: b
                ? createImageUrl(ctx, 'Backdrop', b, null, {
                    width: 1280,
                    height: 720,
                  })
                : null,
            }
          })
      }),
  })
}

export interface DiscoverRating {
  critic: number | null
  /** audienceScore / 10 (0-10 scale) */
  audience: number | null
}

/**
 * Rotten Tomatoes ratings (`getDiscoverRating`): movie -> critic + audience, tv -> critic only, person /
 * unknown -> none. Failures (404 included) give an empty rating and are not retried. Keyed by type and id
 * (upstream keys only by id, so a movie and a show with the same TMDB id collide).
 */
export function useDiscoverRating(type: string | null | undefined, id: number | null | undefined) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  return useQuery({
    queryKey: key('rating', type, id),
    enabled: active && id != null && (type === 'movie' || type === 'tv'),
    staleTime: Infinity,
    retry: false,
    queryFn: async ({ signal }): Promise<DiscoverRating> => {
      try {
        if (type === 'movie') {
          const r = await seerrApi.movieRatings(id!, { signal })
          return {
            critic: r.criticsScore ?? null,
            audience: r.audienceScore != null ? r.audienceScore / 10 : null,
          }
        }
        const r = await seerrApi.tvRatings(id!, { signal })
        return { critic: r.criticsScore ?? null, audience: null }
      } catch {
        return { critic: null, audience: null }
      }
    },
  })
}

export interface RequestGridItem {
  request: MediaRequest
  item: DiscoverItem
}

/** Run `fn` over `items` with at most `limit` in flight (upstream Semaphore(3)). */
async function mapLimit<T, R>(items: T[], limit: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await fn(items[i])
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}

/**
 * Request tab (`SeerrRequestsViewModel`): GET /request, then each title's details, 3 at a time. Any failure fails the
 * tab. The details go into each title's own entry, so coming back within 5 minutes reads only the list again.
 */
export function useRequests() {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  const client = useQueryClient()
  return useQuery({
    queryKey: key('requests'),
    enabled: active,
    queryFn: ({ signal }) =>
      guard(async (): Promise<RequestGridItem[]> => {
        const results = (await seerrRead.requests({ signal })).results ?? []
        const usable = results.filter((r) => r.media?.tmdbId != null && (r.type === 'movie' || r.type === 'tv'))
        return mapLimit(usable, 3, async (request) => {
          const type = request.type === 'movie' ? 'movie' : 'tv'
          return { request, item: fromTitle(ctx, type, await client.fetchQuery(titleQuery(key, type, request.media!.tmdbId!))) }
        })
      }),
  })
}

export interface PagerPage {
  items: DiscoverItem[]
  total: number
  page: number
}

/**
 * `DiscoverRequestPager`: 20 per Seerr page (1-indexed), fetched on demand as the grid scrolls.
 */
export function useDiscoverPager(type: DiscoverRequestType, filter: DiscoverFilter, sort: DiscoverSortAndDirection) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  const hasSort = type === 'DISCOVER_MOVIES' || type === 'DISCOVER_TV'
  return useInfiniteQuery({
    queryKey: key('pager', type, filter, hasSort ? sort : null),
    enabled: active,
    staleTime: 5 * 60_000,
    initialPageParam: 1,
    getNextPageParam: (last: PagerPage, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0)
      return loaded < last.total && last.items.length > 0 ? last.page + 1 : undefined
    },
    queryFn: ({ pageParam, signal }) => guard(() => discoverPage(ctx, type, filter, hasSort ? sort : null, pageParam, signal)),
  })
}

export interface FilterValue {
  label: string
  value: number | string
}

/** `FilterOptionCache.getDiscoverFilterOptionValues` (1 h cache). */
export function useFilterValues(kind: DiscoverFilterKind | null, isTv: boolean) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  return useQuery({
    queryKey: key('filterValues', kind, isTv),
    enabled: active && kind != null,
    staleTime: 60 * 60_000,
    queryFn: ({ signal }) =>
      guard(async (): Promise<FilterValue[]> => {
        switch (kind) {
          case 'genres': {
            const list = isTv ? await seerrApi.genreSliderTv({ signal }) : await seerrApi.genreSliderMovie({ signal })
            return list.filter((g) => g.id != null && g.name != null).map((g) => ({ label: g.name!, value: g.id! }))
          }
          case 'studios': {
            // Region hard-coded to US upstream (FilterOptionCache TODO).
            const list = isTv
              ? await seerrApi.watchProvidersTv('US', { signal })
              : await seerrApi.watchProvidersMovies('US', { signal })
            return list.filter((p) => p.id != null && p.name != null).map((p) => ({ label: p.name!, value: p.id! }))
          }
          case 'status':
            return TV_SHOW_STATUSES.map((label, value) => ({ label, value }))
          case 'certification':
            return (isTv ? TV_CERTIFICATIONS : MOVIE_CERTIFICATIONS).map((c) => ({ label: c, value: c }))
          case 'rating':
            return Array.from({ length: 10 }, (_, i) => ({
              label: String(i + 1),
              value: i + 1,
            }))
          default:
            return []
        }
      }),
  })
}

// ---------------------------------------------------------------------------------------------
// Details

type SeerrKey = ReturnType<typeof useSeerrKey>
type TitleData<K extends 'movie' | 'tv'> = K extends 'movie' ? MovieDetails : TvDetails

/**
 * One title's Seerr details: the one cache entry the Discover pages, the Jellyfin series button, Request content's
 * rows and the Requests tab share, fresh for 5 minutes (a list of rows must not refetch them all on every focus).
 */
function titleQuery<K extends 'movie' | 'tv'>(key: SeerrKey, type: K, id: number | null) {
  return {
    queryKey: key(type, id),
    staleTime: 5 * 60_000,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      guard(() => (type === 'movie' ? seerrRead.movie(id!, { signal }) : seerrRead.tv(id!, { signal })) as Promise<TitleData<K>>),
  }
}

/**
 * One title's details. `fresh`: read again on every visit and window focus, as upstream's film page does on every
 * resume (LifecycleResumeEffect); otherwise fresh for 5 minutes (Discover's show page, Request content's rows).
 */
export function useTitleDetails<K extends 'movie' | 'tv'>(type: K, id: number | null, { enabled = true, fresh = false } = {}) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  return useQuery({ ...titleQuery(key, type, id), enabled: active && enabled && id != null, ...(fresh && { staleTime: 0, refetchOnWindowFocus: true }) })
}

/** "More like this" / "Recommended" (page 1); also the "Discover" row of a Jellyfin film or show page. */
function relatedQuery(key: SeerrKey, ctx: ImageContext, type: 'movie' | 'tv', kind: 'similar' | 'recommendations', id: number | null) {
  return {
    queryKey: key(type, id, kind),
    staleTime: 30 * 60_000,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      guard(async (): Promise<DiscoverItem[]> => {
        if (type === 'movie') {
          const r = kind === 'similar' ? await seerrRead.movieSimilar(id!, 1, { signal }) : await seerrRead.movieRecommendations(id!, 1, { signal })
          return (r.results ?? []).map((x) => fromMovie(ctx, x))
        }
        const r = kind === 'similar' ? await seerrRead.tvSimilar(id!, 1, { signal }) : await seerrRead.tvRecommendations(id!, 1, { signal })
        return (r.results ?? []).map((x) => fromTv(ctx, x))
      }),
  }
}

export function useRelated(type: 'movie' | 'tv', kind: 'similar' | 'recommendations', id: number | null) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  return useQuery({ ...relatedQuery(key, ctx, type, kind, id), enabled: active && id != null })
}

/** A person's credits, cast and crew merged; also the "Discover" row of a Jellyfin person page. */
function creditsQuery(key: SeerrKey, ctx: ImageContext, id: number | null) {
  return {
    queryKey: key('person', id),
    staleTime: 30 * 60_000,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      guard(async (): Promise<DiscoverItem[]> => {
        const c = await seerrRead.personCombinedCredits(id!, { signal })
        return mergeCredits([...(c.cast ?? []).map((x) => fromCredit(ctx, x)), ...(c.crew ?? []).map((x) => fromCredit(ctx, x))])
      }),
  }
}

export function usePersonCredits(id: number | null) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  return useQuery({ ...creditsQuery(key, ctx, id), enabled: active && id != null })
}

// ---------------------------------------------------------------------------------------------
// Request options (`SeerrService.getProfilesAndFolders`)

export interface SeerrProfile {
  id: number
  name: string
  isDefault: boolean
}

export interface SeerrRootFolder {
  id: number
  path: string
  freeSpace: string
  isDefault: boolean
}

export interface SeerrRequestData {
  serverId: number
  server4kId: number
  profiles: SeerrProfile[]
  rootFolders: SeerrRootFolder[]
  profiles4k: SeerrProfile[]
  rootFolders4k: SeerrRootFolder[]
}

export const EMPTY_REQUEST_DATA: SeerrRequestData = {
  serverId: -1,
  server4kId: -1,
  profiles: [],
  rootFolders: [],
  profiles4k: [],
  rootFolders4k: [],
}

export const hasAdvancedData = (d: SeerrRequestData) =>
  d.profiles.length > 0 || d.rootFolders.length > 0 || d.profiles4k.length > 0 || d.rootFolders4k.length > 0

function pickServer(list: ServiceServer[], is4k: boolean): ServiceServer | undefined {
  return list.find((s) => s.isDefault && !!s.is4k === is4k) ?? list.find((s) => !!s.is4k === is4k)
}

function profilesAndFolders(d: ServiceDetails, locale?: string) {
  const activeProfile = d.server?.activeProfileId
  const activeDir = d.server?.activeDirectory
  const profiles = (d.profiles ?? [])
    .filter((p) => p.id != null && p.name != null)
    .map((p) => ({
      id: p.id!,
      name: p.name!,
      isDefault: p.id === activeProfile,
    }))
  const rootFolders = (d.rootFolders ?? [])
    .filter((f) => f.id != null && f.path != null)
    .map((f) => ({
      id: f.id!,
      path: f.path!,
      freeSpace: f.freeSpace != null ? formatBytes(f.freeSpace, undefined, undefined, locale) : '',
      isDefault: f.path === activeDir,
    }))
  return { profiles, rootFolders }
}

/**
 * Radarr/Sonarr servers, quality profiles and root folders, fetched only for users with REQUEST_ADVANCED
 * (admins implied). Everyone else gets empty data and requests use the server defaults.
 */
export async function getProfilesAndFolders(
  type: 'movie' | 'tv',
  user: SeerrUser | null,
  locale?: string,
): Promise<SeerrRequestData> {
  if (!hasPermission(user, 'REQUEST_ADVANCED')) return EMPTY_REQUEST_DATA
  let result = { ...EMPTY_REQUEST_DATA }
  const servers = type === 'movie' ? await seerrApi.radarrServers() : await seerrApi.sonarrServers()
  const detail = (id: number) => (type === 'movie' ? seerrApi.radarrServer(id) : seerrApi.sonarrServer(id))
  const normal = pickServer(servers, false)
  const four = pickServer(servers, true)
  if (normal?.id != null) {
    const pf = profilesAndFolders(await detail(normal.id), locale)
    result = {
      ...result,
      serverId: normal.id,
      profiles: pf.profiles,
      rootFolders: pf.rootFolders,
    }
  }
  if (four?.id != null) {
    const pf = profilesAndFolders(await detail(four.id), locale)
    result = {
      ...result,
      server4kId: four.id,
      profiles4k: pf.profiles,
      rootFolders4k: pf.rootFolders,
    }
  }
  return result
}


// ---------------------------------------------------------------------------------------------
// Integration points for the Jellyfin pages and the main search (spec 04 §D.4); not used by Discover itself.

type TmdbItem = { Type?: string | null; ProviderIds?: Record<string, string | null> | null } | null | undefined

const tmdbIdOf = (item: TmdbItem): number | null => {
  const raw = item?.ProviderIds?.Tmdb
  const n = raw ? Number(raw) : NaN
  return Number.isInteger(n) && n > 0 ? n : null
}

/**
 * `SeerrService.similar(item)` for a Jellyfin Movie / Series / Season / Episode / Person: the "Discover" row of
 * those pages. Disabled (data undefined) while Seerr is not linked; an item without a Tmdb id gives []. The same cache
 * entries as Discover's own pages ("More like this", a person's credits), so opening those asks nothing again.
 */
export function useSeerrSimilarFor(item: TmdbItem) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  const tmdb = tmdbIdOf(item)
  const type = item?.Type ?? null
  const shared =
    tmdb == null
      ? null
      : type === 'Movie'
        ? relatedQuery(key, ctx, 'movie', 'similar', tmdb)
        : type === 'Series' || type === 'Season' || type === 'Episode'
          ? relatedQuery(key, ctx, 'tv', 'similar', tmdb)
          : type === 'Person'
            ? creditsQuery(key, ctx, tmdb)
            : null
  return useQuery({
    ...(shared ?? { queryKey: key('similarFor', type, tmdb), staleTime: 30 * 60_000, queryFn: async (): Promise<DiscoverItem[]> => [] }),
    enabled: active && item != null,
  })
}

/** `SeerrService.getTvSeries(series)`: drives the Jellyfin series page's "Discover" button (shown only on success). */
export function useSeerrSeriesFor(series: TmdbItem) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  const tmdb = tmdbIdOf(series)
  // the show's own details entry, as its Discover page reads it: opening that page asks nothing again
  const select = useCallback((tv: TvDetails) => fromTv(ctx, tv), [ctx])
  return useQuery({ ...titleQuery(key, 'tv', tmdb), enabled: active && tmdb != null, select })
}

/** `discoverPerson(item)`: the Seerr person for a Jellyfin person (link target of its "view more"), or null. */
export function discoverPersonFor(person: TmdbItem & { Name?: string | null; Overview?: string | null }): DiscoverItem | null {
  const tmdb = tmdbIdOf(person)
  if (tmdb == null) return null
  return {
    id: tmdb,
    type: 'person',
    title: person?.Name ?? null,
    subtitle: null,
    overview: person?.Overview ?? null,
    availability: 'UNKNOWN',
    releaseDate: null,
    posterUrl: null,
    backdropUrl: null,
    logoUrl: null,
    jellyfinItemId: null,
  }
}

// ---------------------------------------------------------------------------------------------
// Request content: its search, the person's own requests and their quota

/** A film or a show found by the search: the Discover item plus Seerr's media record (status, seasons). */
export interface FoundTitle extends DiscoverItem {
  type: 'movie' | 'tv'
  mediaInfo: MediaInfo | null
}

/**
 * Seerr's search, page 1, films and shows only (people are left out), with each title's media record: Discover's
 * search tab, Request content and the main search's Discover results all ask this.
 */
export async function searchTitles(ctx: ImageContext, q: string, signal?: AbortSignal): Promise<FoundTitle[]> {
  return ((await seerrRead.search(q, 1, { signal })).results ?? [])
    .filter((r) => r.mediaType === 'movie' || r.mediaType === 'tv')
    .map((r) => ({ ...fromSearch(ctx, r), type: r.mediaType as 'movie' | 'tv', mediaInfo: r.mediaInfo ?? null }))
}

/**
 * The title search of Discover's search tab (`DiscoverSearchViewModel`: page 1, films and shows only) and of Request
 * content, one entry for both, fresh for a minute (a request's status can change). `keepPrevious`: the previous results
 * stay while the next load (Request content).
 */
export function useTitleSearch(query: string, keepPrevious = false) {
  const { active } = useSeerrSession()
  const key = useSeerrKey()
  const ctx = useSeerrImageContext()
  const q = query.trim()
  return useQuery({
    queryKey: key('search', q),
    enabled: active && q.length > 0,
    staleTime: 60_000,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    queryFn: ({ signal }) => guard(() => searchTitles(ctx, q, signal)),
  })
}

/** How many of the person's own requests "Your requests" lists (newest first). */
export const MY_REQUESTS_TAKE = 50

/** The person's own requests (`GET /request?requestedBy=me`), newest first, every status. */
export function useMyRequests() {
  const { active, user } = useSeerrSession()
  const key = useSeerrKey()
  return useQuery({
    queryKey: key('myRequests'),
    enabled: active && user != null,
    staleTime: 30_000,
    queryFn: ({ signal }) =>
      guard(async (): Promise<MediaRequest[]> => {
        const page = await seerrRead.requests({
          signal,
          query: { take: MY_REQUESTS_TAKE, skip: 0, filter: 'all', sort: 'added', requestedBy: user!.id },
        })
        // Seerr answers a manager with everyone's requests when it ignores requestedBy (older versions): keep the person's own.
        return (page.results ?? []).filter((r) => r.requestedBy?.id == null || r.requestedBy.id === user!.id)
      }),
  })
}

/** The person's request limits; a failure counts as "no limits shown" (the line is a hint, never a blocker). */
export function useQuota() {
  const { active, user } = useSeerrSession()
  const key = useSeerrKey()
  return useQuery({
    queryKey: key('quota'),
    enabled: active && user != null,
    staleTime: 60_000,
    retry: false,
    queryFn: async ({ signal }): Promise<SeerrQuota | null> => {
      try {
        return await seerrApi.quota(user!.id, { signal })
      } catch {
        return null
      }
    },
  })
}
