/**
 * The Seerr endpoints upstream calls (spec 04 §D.11), one typed function each. Paths are Seerr's own (below
 * `/api/v1`); our server (/wh-api/seerr) passes on only those its allowlist names. There is no sign-in or sign-out:
 * nobody signs in to Seerr on the web.
 */
import { SeerrError, seerrFetch, type SeerrQuery, type SeerrRequestOptions } from './client'
import { SeerrAvailability } from './status'
import type {
  GenreSlider,
  MediaRequest,
  MovieDetails,
  MovieResult,
  Paged,
  PersonCombinedCredits,
  PublicSettings,
  RatingsResponse,
  RequestPage,
  RequestPostBody,
  SearchResult,
  SeerrQuota,
  SeerrUser,
  ServiceDetails,
  ServiceServer,
  TvDetails,
  TvResult,
  WatchProviderDetails,
} from './types'

/** A caller's own options, passed on as they are. */
type Opts = Pick<SeerrRequestOptions, 'signal'>

/**
 * Seerr answers 202 with only `{ message }` when a show has no season left to ask for (it still lists them as in the
 * library), so a 2xx without a request is a refusal, not a request.
 */
export function madeRequest(r: MediaRequest | { message?: string }): MediaRequest {
  if (typeof (r as MediaRequest).id !== 'number') throw new SeerrError(202, (r as { message?: string }).message || 'No request was made', r)
  const req = r as MediaRequest
  // A film Seerr still lists as in the library (an item gone from Jellyfin, before Seerr's own sync notices): Seerr
  // marks the request done at once ("Media already exists") and sends nothing to Radarr. Said like the 202 above.
  if (req.type === 'movie' && req.media?.status === SeerrAvailability.AVAILABLE) throw new SeerrError(202, 'Media already exists', r)
  return req
}

/** Why Seerr refused a request, when the person can't fix it by trying again. */
export type RequestRefusal = 'exists' | 'listed'

export function requestRefusal(e: unknown): RequestRefusal | null {
  if (!(e instanceof SeerrError)) return null
  // 409 "Request for this media already exists." (an open request of someone's for the same title)
  if (e.status === 409) return 'exists'
  // 202 "No seasons available to request" (every season still listed as in the library or asked for), or a film
  // request Seerr closed at once because it still lists the film as in the library
  if (e.status === 202) return 'listed'
  return null
}

/** Who-am-I and the public settings answer within upstream's test-connection budget (connect 2 s + read 6 s). */
const LOGIN_TIMEOUT_MS = 8000

export const seerrApi = {
  // auth
  me: (o: Opts = {}) => seerrFetch<SeerrUser>('/auth/me', { ...o, timeoutMs: LOGIN_TIMEOUT_MS }),
  publicSettings: (o: Opts = {}) => seerrFetch<PublicSettings>('/settings/public', { ...o, timeoutMs: LOGIN_TIMEOUT_MS }),

  // discover
  search: (query: string, page = 1, o: Opts = {}) => seerrFetch<Paged<SearchResult>>('/search', { ...o, query: { query, page } }),
  trending: (page = 1, o: Opts = {}) => seerrFetch<Paged<SearchResult>>('/discover/trending', { ...o, query: { page } }),
  discoverMovies: (query: SeerrQuery, o: Opts = {}) => seerrFetch<Paged<MovieResult>>('/discover/movies', { ...o, query }),
  discoverTv: (query: SeerrQuery, o: Opts = {}) => seerrFetch<Paged<TvResult>>('/discover/tv', { ...o, query }),
  upcomingMovies: (page = 1, o: Opts = {}) => seerrFetch<Paged<MovieResult>>('/discover/movies/upcoming', { ...o, query: { page } }),
  upcomingTv: (page = 1, o: Opts = {}) => seerrFetch<Paged<TvResult>>('/discover/tv/upcoming', { ...o, query: { page } }),
  genreSliderMovie: (o: Opts = {}) => seerrFetch<GenreSlider[]>('/discover/genreslider/movie', o),
  genreSliderTv: (o: Opts = {}) => seerrFetch<GenreSlider[]>('/discover/genreslider/tv', o),
  watchProvidersMovies: (watchRegion: string, o: Opts = {}) => seerrFetch<WatchProviderDetails[]>('/watchproviders/movies', { ...o, query: { watchRegion } }),
  watchProvidersTv: (watchRegion: string, o: Opts = {}) => seerrFetch<WatchProviderDetails[]>('/watchproviders/tv', { ...o, query: { watchRegion } }),

  // details
  movie: (id: number, o: Opts = {}) => seerrFetch<MovieDetails>(`/movie/${id}`, o),
  movieRatings: (id: number, o: Opts = {}) => seerrFetch<RatingsResponse>(`/movie/${id}/ratings`, o),
  movieSimilar: (id: number, page = 1, o: Opts = {}) => seerrFetch<Paged<MovieResult>>(`/movie/${id}/similar`, { ...o, query: { page } }),
  movieRecommendations: (id: number, page = 1, o: Opts = {}) => seerrFetch<Paged<MovieResult>>(`/movie/${id}/recommendations`, { ...o, query: { page } }),
  tv: (id: number, o: Opts = {}) => seerrFetch<TvDetails>(`/tv/${id}`, o),
  tvRatings: (id: number, o: Opts = {}) => seerrFetch<RatingsResponse>(`/tv/${id}/ratings`, o),
  tvSimilar: (id: number, page = 1, o: Opts = {}) => seerrFetch<Paged<TvResult>>(`/tv/${id}/similar`, { ...o, query: { page } }),
  tvRecommendations: (id: number, page = 1, o: Opts = {}) => seerrFetch<Paged<TvResult>>(`/tv/${id}/recommendations`, { ...o, query: { page } }),
  personCombinedCredits: (id: number, o: Opts = {}) => seerrFetch<PersonCombinedCredits>(`/person/${id}/combined_credits`, o),

  // requests
  /** `query`: take, skip, filter, sort, requestedBy (the Request content page asks for the person's own). */
  requests: (o: Opts & { query?: SeerrQuery } = {}) => seerrFetch<RequestPage>('/request', o),
  createRequest: async (body: RequestPostBody) => madeRequest(await seerrFetch<MediaRequest | { message?: string }>('/request', { method: 'POST', body })),
  deleteRequest: (id: number) => seerrFetch<unknown>(`/request/${id}`, { method: 'DELETE' }),

  /** The person's own request limits (web: the Request content page's quota line). */
  quota: (userId: number, o: Opts = {}) => seerrFetch<SeerrQuota>(`/user/${userId}/quota`, o),

  // radarr / sonarr (advanced request options)
  radarrServers: (o: Opts = {}) => seerrFetch<ServiceServer[]>('/service/radarr', o),
  radarrServer: (id: number, o: Opts = {}) => seerrFetch<ServiceDetails>(`/service/radarr/${id}`, o),
  sonarrServers: (o: Opts = {}) => seerrFetch<ServiceServer[]>('/service/sonarr', o),
  sonarrServer: (id: number, o: Opts = {}) => seerrFetch<ServiceDetails>(`/service/sonarr/${id}`, o),
} as const
