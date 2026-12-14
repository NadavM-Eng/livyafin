import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import {
  canRequestTv,
  canUserCancelRequest,
  createImageUrl,
  fromCredit,
  fromTv,
  hasOpenRequest,
  jellyfinIdOf,
  requestToCancel,
  seriesAvailability,
  useTitleDetails,
} from '../../api/seerr'
import { formatDuration, plainT } from '../../lib/format'
import { ErrorMessage, LoadingPage } from '../../ui'
import { meanEpisodeRuntime, trailersOf } from './detailHelpers'
import { DiscoverButtons } from './DiscoverButtons'
import styles from './DiscoverDetails.module.css'
import { DiscoverDetailsHeader } from './DiscoverDetailsHeader'
import { DiscoverDetailsRows } from './DiscoverDetailsRows'
import { goToJellyfinHref, jellyfinHref } from '../common/requests/links'
import { RequestNotice } from '../common/requests/RequestNotice'
import { seasonRows } from '../common/requests/requestStatus'
import { SeasonsDialog } from '../common/requests/SeasonsDialog'
import type { RequestChoice } from '../common/requests/useRequestFlow'
import { RequestOptionsDialog } from './RequestOptionsDialog'
import { SeasonStatusList } from './SeasonStatusList'
import { useDiscoverBackdrop, useDiscoverDetails } from './useDiscoverDetails'

/**
 * Seerr TV page (`DiscoverSeriesDetails`): header (first air date, mean episode runtime, critic score,
 * genres, overview), buttons, season status, people, "More like this", "Recommended". "Request" and "Pending" both
 * lead, through the options step, to Request content's seasons dialog. Web (owner, 2026-12-11, one request flow):
 * upstream edits the person's own pending request; here its seasons are locked and the new ones go in a new request.
 */
export function DiscoverSeriesDetails({ id }: { id: number }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { seerr, ctx, rating, similar, recommended, options, flow } = useDiscoverDetails('tv', id)
  const tvQ = useTitleDetails('tv', id)
  const tv = tvQ.data
  const userId = seerr.user?.id ?? null

  const item = useMemo(() => (tv ? fromTv(ctx, tv) : null), [tv, ctx])
  useDiscoverBackdrop('tv', item)

  const seasons = useMemo(() => (tv ? seasonRows(tv, false) : []), [tv])
  const { close } = options
  const { openSeasons } = flow
  // the seasons dialog, open with the options step's choice (null: the dialog asks for 4K itself)
  const choose = useCallback(
    (choice: RequestChoice | null) => {
      close()
      if (tv && item) openSeasons({ id, title: tv.name ?? '', posterUrl: item.posterUrl, year: null }, { choice })
    },
    [close, openSeasons, id, tv, item],
  )

  if (tvQ.isPending) return <LoadingPage delayMs={300} label={t('loading')} />
  if (tvQ.isError || !tv || !item) return <ErrorMessage title={t('web_seerr_error_occurred')} detail={tvQ.error?.message} />

  const people = [...(tv.credits?.cast ?? []), ...(tv.credits?.crew ?? [])].map((c) => fromCredit(ctx, c))
  const runtime = meanEpisodeRuntime(tv)
  const jfId = jellyfinIdOf(tv.mediaInfo)

  return (
    <div className={styles.page}>
      <section data-focus-scroll-anchor>
        <DiscoverDetailsHeader
          title={tv.name ?? null}
          logoSrc={createImageUrl(ctx, 'Logo', null, tv.mediaInfo)}
          parts={[tv.firstAirDate ?? null, runtime ? formatDuration(plainT(t), runtime * 60_000) : null]}
          rating={rating}
          genres={(tv.genres ?? []).map((g) => g.name).filter((n): n is string => !!n)}
          overview={tv.overview ?? null}
        />
        <DiscoverButtons
          availability={seriesAvailability(tv, userId)}
          canRequest={canRequestTv(seerr.user)}
          openRequest={hasOpenRequest(tv.mediaInfo?.requests)}
          canCancel={canUserCancelRequest(seerr.user, tv.mediaInfo?.requests)}
          trailers={trailersOf(tv.relatedVideos)}
          onRequest={options.start}
          onPending={options.start}
          goToHref={jfId ? jellyfinHref('tv', jfId) : null}
          onGoToMissing={() => {
            const href = goToJellyfinHref(tv.mediaInfo, 'tv', plainT(t))
            if (href) void navigate(href)
          }}
          onCancel={() => {
            const r = requestToCancel(seerr.user, tv.mediaInfo?.requests)
            if (r) void flow.cancel({ type: 'tv', id, title: tv.name ?? '' }, r.id)
          }}
        />
      </section>
      <SeasonStatusList seasons={seasons} />
      <DiscoverDetailsRows people={people} similar={similar} recommended={recommended} />
      <RequestOptionsDialog
        open={options.open}
        kind="tv"
        data={options.data}
        title={tv.name ?? ''}
        requestEnabled={seerr.flags.requestTvEnabled}
        request4kEnabled={seerr.flags.request4kTvEnabled}
        onChoose={choose}
        onClose={options.close}
      />
      <SeasonsDialog flow={flow} />
      <RequestNotice flow={flow} />
    </div>
  )
}
