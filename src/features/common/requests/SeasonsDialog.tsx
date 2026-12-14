// The one seasons dialog (a bottom sheet on phones, from the shared Dialog): poster and title, "All seasons", one row per season with Seerr's name for it, Specials too when the show has them (available or requested ones ticked, grey and locked, with their status), "In 4K" with rights, Cancel and "Request 2 seasons". Used by Request content, Discover and the Calendar.
import clsx from 'clsx'
import { useMemo, useState } from 'react'
import { ltr } from '../../../lib/bidi'
import { useTranslate } from '../useTranslate'
import { fromTv, pictureAt, seerrApi, useSeerrImageContext, useSeerrSession, useTitleDetails, yearOfDate } from '../../../api/seerr'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import cal from '../../../ui/webLook/webLook.module.css'
import req from './requests.module.css'
import {
  allSeasonsState,
  initialSeasons,
  requestableSeasons,
  seasonCount,
  wholeShowSeasons,
  seasonRows,
  seasonTicked,
  toggleAllSeasons,
  toggleSeasonRow,
} from './requestStatus'
import { showLine, submitSeasonsLabel } from './requestText'
import { SeasonCheckRow } from './SeasonCheckRow'
import styles from './SeasonsDialog.module.css'
import { StatusLine } from './StatusLine'
import type { RequestFlow, SeasonsOpen } from './useRequestFlow'
import { LineIcon } from '../../../ui/web/LineIcon'

/** The flow's seasons dialog: open while `flow.seasons` is set; what it sends goes back to the flow. */
export function SeasonsDialog({ flow }: { flow: RequestFlow }) {
  const { t } = useTranslate()
  const open = flow.seasons
  return (
    <WebDialog
      open={open != null}
      onClose={flow.closeSeasons}
      label={open ? t('web_request_seasons_title', { title: open.target.title }) : undefined}
      size="form"
      className={clsx(cal.cal, req.req)}
    >
      {/* a fresh choice every time it opens */}
      {open && <SeasonsBody key={`${open.target.id}:${open.preselect.join(',')}`} {...open} flow={flow} />}
    </WebDialog>
  )
}

function SeasonsBody({ target, preselect, choice, flow }: SeasonsOpen & { flow: RequestFlow }) {
  const onClose = flow.closeSeasons
  const { t } = useTranslate()
  const seerr = useSeerrSession()
  const ctx = useSeerrImageContext()
  const details = useTitleDetails('tv', target.id)
  const tv = details.data
  const normalOk = seerr.flags.requestTvEnabled
  const fourKOk = seerr.flags.request4kTvEnabled
  const partial = seerr.settings?.partialRequestsEnabled !== false
  // the specials, as the TV app lists them, unless Seerr itself takes no request for them
  const specials = seerr.settings?.enableSpecialEpisodes !== false
  // only 4K may be asked for: the request is a 4K one, without the box
  const [own4k, setIs4k] = useState(!normalOk && fourKOk)
  const is4k = choice ? choice.is4k : own4k
  const rows = useMemo(() => (tv ? seasonRows(tv, is4k, { specials }) : []), [tv, is4k, specials])
  const [chosen, setChosen] = useState<Set<number> | null>(null)
  const selected = useMemo(() => chosen ?? initialSeasons(rows, preselect, partial), [chosen, rows, preselect, partial])
  const [busy, setBusy] = useState(false)
  const ticked = requestableSeasons(rows).filter((n) => selected.has(n))
  const count = ticked.length
  // the Calendar knows neither: the show's own poster and first year
  const posterUrl = target.posterUrl ?? (tv ? fromTv(ctx, tv).posterUrl : null)
  const year = target.year ?? yearOfDate(tv?.firstAirDate)
  // no picture at all (or it fails): no empty box beside the title; while the show loads, its place is kept
  const [posterFailed, setPosterFailed] = useState<string | null>(null)
  const showPoster = posterUrl ? posterFailed !== posterUrl : details.isPending

  const submit = async () => {
    if (busy || count === 0) return
    const seasons = [...selected].filter((n) => requestableSeasons(rows).includes(n)).sort((a, b) => a - b)
    setBusy(true)
    try {
      const r = await seerrApi.createRequest({
        mediaType: 'tv',
        mediaId: target.id,
        seasons,
        is4k: is4k || undefined,
        serverId: choice?.serverId,
        profileId: choice?.profileId,
        rootFolder: choice?.rootFolder,
      })
      flow.seasonsSent(target, r)
    } catch (e) {
      flow.seasonsFailed(target, seasons, e)
    } finally {
      setBusy(false)
      onClose()
    }
  }

  return (
    <div className={styles.body} data-request-seasons={target.id}>
      <div className={styles.head}>
        {showPoster && (
          <span className={clsx(req.poster, styles.poster)} aria-hidden>
            {posterUrl && <img src={pictureAt(posterUrl, 64) ?? undefined} alt="" onError={() => setPosterFailed(posterUrl)} />}
          </span>
        )}
        <div className={styles.headText}>
          <h2 dir="auto" className={styles.title}>
            {tv?.name ?? target.title}
          </h2>
          <span className={styles.sub}>{showLine(t, year, seasonCount(tv))}</span>
        </div>
      </div>
      <div className={styles.section} role="group" aria-label={t('web_request_all_seasons')}>
        {details.isPending ? (
          <div className={styles.loading} aria-busy="true" aria-label={t('loading')}>
            {[0, 1, 2].map((i) => (
              <span key={i} className={req.bar} />
            ))}
          </div>
        ) : details.isError || !tv ? (
          <div className={styles.error} role="alert">
            <span>{t('web_request_error_title')}</span>
            <WebButton kind="outline" onClick={() => void details.refetch()}>
              <LineIcon name="refresh" size={16} />
              {t('web_request_try_again')}
            </WebButton>
          </div>
        ) : (
          <>
            <SeasonCheckRow
              strong
              label={t('web_request_all_seasons')}
              state={allSeasonsState(rows, selected)}
              fixed={!partial || wholeShowSeasons(rows).length === 0}
              onToggle={() => setChosen(toggleAllSeasons(rows, selected))}
              data-request-season="all"
            />
            {rows.map((s) => (
              <SeasonCheckRow
                key={s.n}
                label={<span dir="auto">{s.name ?? (s.n === 0 ? t('web_request_specials') : t('web_request_season_n', { n: ltr(s.n) }))}</span>}
                state={seasonTicked(s) || selected.has(s.n) ? 'on' : 'off'}
                locked={s.locked}
                fixed={!partial}
                onToggle={() => setChosen(toggleSeasonRow(rows, s.n, selected))}
                episodes={s.episodes != null ? t('web_request_episodes', { count: s.episodes }) : null}
                status={s.status !== 'none' ? <StatusLine status={s.status} /> : null}
                data-request-season={String(s.n)}
              />
            ))}
          </>
        )}
      </div>
      {normalOk && fourKOk && !choice && (
        <div className={styles.section}>
          <SeasonCheckRow
            label={t('web_request_in_4k')}
            state={is4k ? 'on' : 'off'}
            onToggle={() => {
              setIs4k((v) => !v)
              setChosen(null)
            }}
            data-request-season="4k"
          />
        </div>
      )}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose} data-request-action="seasons-cancel">
          {t('web_request_cancel')}
        </WebButton>
        <WebButton kind="primary" disabled={busy || count === 0} onClick={() => void submit()} data-request-action="seasons-submit">
          {submitSeasonsLabel(t, ticked)}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
