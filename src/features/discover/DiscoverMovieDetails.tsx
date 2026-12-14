import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import {
  canRequestMovies,
  canUserCancelRequest,
  hasOpenRequest,
  createImageUrl,
  fromCredit,
  fromMovie,
  requestToCancel,
  useTitleDetails,
  availabilityFrom,
} from '../../api/seerr'
import { formatDuration, plainT } from '../../lib/format'
import { ErrorMessage, LoadingPage } from '../../ui'
import { directorNames, localeCountry, movieCertification, trailersOf } from './detailHelpers'
import { DiscoverButtons } from './DiscoverButtons'
import styles from './DiscoverDetails.module.css'
import { DiscoverDetailsHeader } from './DiscoverDetailsHeader'
import { DiscoverDetailsRows } from './DiscoverDetailsRows'
import { goToJellyfinHref, jellyfinHref } from '../common/requests/links'
import { RequestNotice } from '../common/requests/RequestNotice'
import type { RequestChoice } from '../common/requests/useRequestFlow'
import { RequestOptionsDialog } from './RequestOptionsDialog'
import { useDiscoverBackdrop, useDiscoverDetails } from './useDiscoverDetails'
import { jellyfinIdOf } from '../../api/seerr'

/**
 * Seerr movie page (`DiscoverMovieDetails`): header, buttons, people (cast then crew), "More like this",
 * "Recommended". Rows always open Seerr pages; "Go to" opens the Jellyfin movie.
 */
export function DiscoverMovieDetails({ id }: { id: number }) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { seerr, ctx, rating, similar, recommended, options, flow } = useDiscoverDetails('movie', id)
  const movieQ = useTitleDetails('movie', id, { fresh: true })
  const movie = movieQ.data
  const movieTitle = movie?.title ?? ''

  const item = useMemo(() => (movie ? fromMovie(ctx, movie) : null), [movie, ctx])
  useDiscoverBackdrop('movie', item)

  const { close } = options
  const choose = useCallback(
    (c: RequestChoice | null) => {
      close()
      if (c) void flow.requestFilm({ type: 'movie', id, title: movieTitle }, c)
    },
    [close, flow, id, movieTitle],
  )

  if (movieQ.isPending) return <LoadingPage delayMs={300} label={t('loading')} />
  if (movieQ.isError || !movie || !item) {
    return <ErrorMessage title={t('web_seerr_error_occurred')} detail={movieQ.error?.message} />
  }

  const people = [...(movie.credits?.cast ?? []), ...(movie.credits?.crew ?? [])].map((c) => fromCredit(ctx, c))
  const runtime = movie.runtime ? formatDuration(plainT(t), Math.round(movie.runtime) * 60_000) : null
  const cert = movieCertification(movie, localeCountry(i18n.language))
  const jfId = jellyfinIdOf(movie.mediaInfo)
  const title = `${movie.title ?? ''} (${movie.releaseDate ?? ''})`

  return (
    <div className={styles.page}>
      <section data-focus-scroll-anchor>
        <DiscoverDetailsHeader
          title={movie.title ?? null}
          logoSrc={createImageUrl(ctx, 'Logo', null, movie.mediaInfo)}
          parts={[movie.releaseDate ?? null, runtime, cert]}
          rating={rating}
          genres={(movie.genres ?? []).map((g) => g.name).filter((n): n is string => !!n)}
          tagline={movie.tagline}
          overview={movie.overview ?? null}
          directedBy={directorNames(movie)}
        />
        <DiscoverButtons
          availability={availabilityFrom(movie.mediaInfo?.status)}
          canRequest={canRequestMovies(seerr.user)}
          openRequest={hasOpenRequest(movie.mediaInfo?.requests)}
          canCancel={canUserCancelRequest(seerr.user, movie.mediaInfo?.requests)}
          trailers={trailersOf(movie.relatedVideos)}
          onRequest={options.start}
          goToHref={jfId ? jellyfinHref('movie', jfId) : null}
          onGoToMissing={() => {
            const href = goToJellyfinHref(movie.mediaInfo, 'movie', plainT(t))
            if (href) void navigate(href)
          }}
          onCancel={() => {
            const r = requestToCancel(seerr.user, movie.mediaInfo?.requests)
            if (r) void flow.cancel({ type: 'movie', id, title: movieTitle }, r.id)
          }}
        />
      </section>
      <DiscoverDetailsRows people={people} similar={similar} recommended={recommended} />
      <RequestOptionsDialog
        open={options.open}
        kind="movie"
        data={options.data}
        title={title}
        requestEnabled={seerr.flags.requestMovieEnabled}
        request4kEnabled={seerr.flags.request4kMovieEnabled}
        onChoose={choose}
        onClose={options.close}
      />
      <RequestNotice flow={flow} />
    </div>
  )
}
