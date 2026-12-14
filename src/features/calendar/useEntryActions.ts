// What a calendar entry can do (Play, Go to show or film, Go to episode, Request through the one request flow: a film in one press, a show through Request content's seasons dialog) and whether each applies, shared by the details dialog, the right-click menu and the rows.
import { useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNav, nav } from '../../app/nav'
import { toast } from '../../app/toast'
import { buildItemImageUrl } from '../../api/images'
import { useSeerrSession } from '../../api/seerr'
import { useSession } from '../../api/session'
import { dp } from '../../theme/scale'
import { useRequestFlow, type RequestFlow } from '../common/requests/useRequestFlow'
import { useProviderLookup } from './api'
import { isRequested, requestKey } from './calendarEntries'
import { canPlay, providerLookups, resolvePlayTarget } from './playTarget'
import type { CalendarEntry } from './types'

/** Why Request is not offered, or null when it is. */
export type RequestBlock = 'library' | 'requested' | 'unlinked' | 'notAllowed' | 'noId' | null

export interface EntryActions {
  canPlay: (e: CalendarEntry) => boolean
  play: (e: CalendarEntry) => Promise<void>
  /** Jellyfin page of the show or film, else its Discover page when Seerr knows it. */
  goToTitle: (e: CalendarEntry) => Promise<void>
  canGoToEpisode: (e: CalendarEntry) => boolean
  goToEpisode: (e: CalendarEntry) => Promise<void>
  requestBlock: (e: CalendarEntry, requested: ReadonlySet<string> | undefined) => RequestBlock
  request: (e: CalendarEntry) => Promise<void>
  /** Request content's flow: its notice (Undo, Try again, Seerr's reason), a show's seasons dialog, and the titles sent from here. */
  flow: RequestFlow
  /** Requests sent from this page, so "Requested" shows before Seerr's list is read again. */
  sent: ReadonlySet<string>
}

export function useEntryActions(): EntryActions {
  const { t } = useTranslation()
  const go = useNav()
  const lookup = useProviderLookup()
  const seerr = useSeerrSession()
  const session = useSession()
  const flow = useRequestFlow()
  // the flow's keys are the Calendar's own (`movie:<tmdbId>`, `tv:<tmdbId>`)
  const sent = useMemo(() => new Set([...flow.overrides].filter(([, o]) => o.kind === 'sent').map(([k]) => k)), [flow.overrides])

  const play = useCallback(
    async (e: CalendarEntry) => {
      const id = await resolvePlayTarget(e, lookup)
      if (!id) {
        toast(t('web_calendar_not_found'))
        return
      }
      // only the series was found: its page, not a play of the whole show
      if (e.event.type === 'Series' && id === e.event.itemId) go.item(id)
      else go.play(id)
    },
    [lookup, go, t],
  )

  const goToTitle = useCallback(
    async (e: CalendarEntry) => {
      const ev = e.event
      if (ev.itemId) return go.item(ev.itemId)
      const series = providerLookups(ev).find((q) => q.types !== 'Episode')
      const found = series ? await lookup(series).catch(() => null) : null
      if (found) return go.item(found)
      if (seerr.active && ev.tmdbId) return go.to(nav.discoverItem(ev.type === 'Series' ? 'tv' : 'movie', ev.tmdbId))
      toast(t('web_calendar_not_found'))
    },
    [go, lookup, seerr.active, t],
  )

  const goToEpisode = useCallback(
    async (e: CalendarEntry) => {
      const ev = e.event
      if (ev.itemEpisodeId) return go.item(ev.itemEpisodeId)
      const q = providerLookups(ev).find((x) => x.types === 'Episode')
      const found = q ? await lookup(q).catch(() => null) : null
      if (found) go.item(found)
      else toast(t('web_calendar_not_found'))
    },
    [go, lookup, t],
  )

  const requestBlock = useCallback(
    (e: CalendarEntry, requested: ReadonlySet<string> | undefined): RequestBlock => {
      const key = requestKey(e.event)
      if (e.available) return 'library'
      if ((key && sent.has(key)) || isRequested(e, requested)) return 'requested'
      if (!seerr.active) return 'unlinked'
      if (!key) return 'noId'
      const allowed = e.event.type === 'Series' ? seerr.flags.requestTvEnabled : seerr.flags.requestMovieEnabled
      return allowed ? null : 'notAllowed'
    },
    [sent, seerr.active, seerr.flags],
  )

  const request = useCallback(
    async (e: CalendarEntry) => {
      const ev = e.event
      const key = requestKey(ev)
      if (!key || ev.tmdbId == null) return
      // a show: choose the seasons (the episode's own season ticked), as on Request content
      if (ev.type === 'Series') {
        flow.openSeasons(
          // the seasons dialog's poster: the show's picture as the details show it (the server's own, else the
          // plugin's); without either the dialog asks Seerr for the show's poster
          {
            id: ev.tmdbId,
            title: ev.title,
            posterUrl: (ev.itemId ? buildItemImageUrl(session?.api.basePath, ev.itemId, 'Primary', { maxWidth: Math.round(dp(64) * 2) }) : null) || ev.posterUrl || null,
            year: null,
          },
          { preselect: ev.seasonNumber != null && ev.seasonNumber > 0 ? [ev.seasonNumber] : [] },
        )
        return
      }
      await flow.requestFilm({ type: 'movie', id: ev.tmdbId, title: ev.title }, { is4k: false })
    },
    [flow, session?.api.basePath],
  )

  return {
    canPlay,
    play,
    goToTitle,
    canGoToEpisode: (e) => e.event.type === 'Series' && !e.collapsed && (!!e.event.itemEpisodeId || e.available),
    goToEpisode,
    requestBlock,
    request,
    flow,
    sent,
  }
}
