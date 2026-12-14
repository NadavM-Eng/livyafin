// The one request flow of Request content, Discover and the Calendar: request a film, open the seasons dialog and take a show's request from it, cancel, and Undo or Try again from the 5-second notice; titles change at once.
import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { invalidateSeerr, requestRefusal, RequestStatus, seerrApi, type MediaRequest, type RequestRefusal } from '../../../api/seerr'
import { toast } from '../../../app/toast'

/** `${type}:${tmdbId}`: one title, whichever list it is in. */
export const titleKey = (type: 'movie' | 'tv', id: number) => `${type}:${id}`
/** The title a `titleKey` names. */
const titleOfKey = (key: string) => {
  const [type, id] = key.split(':')
  return { type: type === 'tv' ? ('tv' as const) : ('movie' as const), id: Number(id) }
}

/** How a row looks before Seerr's own answer is read again. */
export type Override =
  | { kind: 'sent'; status: 'waiting' | 'approved'; at: string }
  | { kind: 'failed' }
  | { kind: 'cancelled' }

export type Notice =
  /** `canUndo`: the request still waits. Seerr 3.5.2 lets a person delete only their own waiting request, so one that approved itself has no Undo. */
  | { kind: 'done'; key: string; title: string; requestId: number; canUndo: boolean }
  | { kind: 'failed'; key: string; title: string; retry: () => void; reason?: RequestRefusal | null }

export interface TitleRef {
  type: 'movie' | 'tv'
  id: number
  title: string
}

/** The show the seasons dialog opens for. */
export interface SeasonsTarget {
  id: number
  title: string
  posterUrl: string | null
  year: number | null
}

/** The open seasons dialog: its show, the seasons ticked when it opens, and Discover's options-step choice. */
export interface SeasonsOpen {
  target: SeasonsTarget
  /** The Calendar: the episode's season; Try again: the last choice. */
  preselect: readonly number[]
  /** Discover's options step: 4K is decided (no "In 4K" row) and its profile and folder go with the request. */
  choice: RequestChoice | null
}

/**
 * What a request asks for beyond the title: 4K, and for advanced users (Discover's options step) the server, quality
 * profile and root folder. Our server checks every field and the permission behind it (server/seerrAccess/viewerRules.ts).
 */
export interface RequestChoice {
  is4k: boolean
  serverId?: number | null
  profileId?: number | null
  rootFolder?: string | null
}

export interface RequestFlow {
  overrides: ReadonlyMap<string, Override>
  /** Titles with a call in flight (their button waits). */
  busy: ReadonlySet<string>
  notice: Notice | null
  /** The seasons dialog, open while set (SeasonsDialog draws it). */
  seasons: SeasonsOpen | null
  requestFilm: (t: TitleRef, choice: RequestChoice) => Promise<void>
  openSeasons: (target: SeasonsTarget, o?: { preselect?: readonly number[]; choice?: RequestChoice | null }) => void
  closeSeasons: () => void
  /** The seasons dialog sent a request. */
  seasonsSent: (target: SeasonsTarget, request: MediaRequest) => void
  /** The seasons dialog's request failed: Try again opens it again with `chosen` ticked (not when Seerr refused it for good). */
  seasonsFailed: (target: SeasonsTarget, chosen: number[], error?: unknown) => void
  cancel: (t: TitleRef, requestId: number) => Promise<void>
  undo: () => Promise<void>
  dismissNotice: () => void
}

const sentStatus = (r: MediaRequest) => (r.status === RequestStatus.APPROVED ? 'approved' : 'waiting')

const tvRef = (s: SeasonsTarget): TitleRef => ({ type: 'tv', id: s.id, title: s.title })

export function useRequestFlow(): RequestFlow {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [overrides, setOverrides] = useState<ReadonlyMap<string, Override>>(new Map())
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set())
  const [notice, setNotice] = useState<Notice | null>(null)
  const [seasons, setSeasons] = useState<SeasonsOpen | null>(null)
  // a second press while the first call is in flight is ignored (no double request)
  const inFlight = useRef(new Set<string>())

  const setOverride = useCallback((key: string, o: Override | null) => {
    setOverrides((m) => {
      const next = new Map(m)
      if (o) next.set(key, o)
      else next.delete(key)
      return next
    })
  }, [])

  const run = useCallback(async (key: string, fn: () => Promise<void>) => {
    if (inFlight.current.has(key)) return
    inFlight.current.add(key)
    setBusy((s) => new Set(s).add(key))
    try {
      await fn()
    } finally {
      inFlight.current.delete(key)
      setBusy((s) => {
        const next = new Set(s)
        next.delete(key)
        return next
      })
    }
  }, [])

  const sent = useCallback(
    (title: TitleRef, r: MediaRequest) => {
      const key = titleKey(title.type, title.id)
      // this device's own clock: "You asked just now" must not depend on the server's clock
      setOverride(key, { kind: 'sent', status: sentStatus(r), at: new Date().toISOString() })
      setNotice({ kind: 'done', key, title: title.title, requestId: r.id, canUndo: r.status === RequestStatus.PENDING })
      void invalidateSeerr(client, title)
    },
    [client, setOverride],
  )

  /** A refusal (already asked for, or still listed as in the library) says why and leaves the row to Seerr's answer. */
  const failed = useCallback(
    (title: TitleRef, retry: () => void, e?: unknown) => {
      const key = titleKey(title.type, title.id)
      const reason = requestRefusal(e)
      setOverride(key, reason ? null : { kind: 'failed' })
      setNotice({ kind: 'failed', key, title: title.title, retry, reason })
      // a reached limit shows on the quota line
      void invalidateSeerr(client, title)
    },
    [client, setOverride],
  )

  const openSeasons = useCallback<RequestFlow['openSeasons']>((target, o = {}) => setSeasons({ target, preselect: o.preselect ?? [], choice: o.choice ?? null }), [])
  const closeSeasons = useCallback(() => setSeasons(null), [])
  const seasonsSent = useCallback<RequestFlow['seasonsSent']>((target, r) => sent(tvRef(target), r), [sent])
  const seasonsFailed = useCallback<RequestFlow['seasonsFailed']>(
    (target, chosen, e) => {
      // Try again opens the same dialog, with the same options-step choice, on the seasons that were ticked
      const choice = seasons?.choice ?? null
      failed(tvRef(target), () => setSeasons({ target, preselect: chosen, choice }), e)
    },
    [failed, seasons],
  )

  const requestFilm = useCallback(
    (title: TitleRef, c: RequestChoice) => {
      const key = titleKey(title.type, title.id)
      const attempt = (): Promise<void> =>
        run(key, async () => {
          try {
            const r = await seerrApi.createRequest({
              mediaType: 'movie',
              mediaId: title.id,
              is4k: c.is4k || undefined,
              serverId: c.serverId,
              profileId: c.profileId,
              rootFolder: c.rootFolder,
            })
            sent(title, r)
          } catch (e) {
            failed(title, () => void attempt(), e)
          }
        })
      return attempt()
    },
    [run, sent, failed],
  )

  /** Cancel and Undo: the title shows as cancelled at once, Seerr deletes the request, the lists are read again. */
  const remove = useCallback(
    async (key: string, requestId: number) => {
      setOverride(key, { kind: 'cancelled' })
      try {
        await seerrApi.deleteRequest(requestId)
        await invalidateSeerr(client, titleOfKey(key))
      } catch {
        toast(t('web_request_cancel_failed'), { long: true })
      } finally {
        setOverride(key, null)
      }
    },
    [setOverride, client, t],
  )

  const cancel = useCallback(
    (title: TitleRef, requestId: number) => {
      const key = titleKey(title.type, title.id)
      return run(key, () => remove(key, requestId))
    },
    [run, remove],
  )

  const dismissNotice = useCallback(() => {
    // the row now shows Seerr's own answer ("Cancel request" for a request still waiting)
    if (notice?.kind === 'done') setOverride(notice.key, null)
    setNotice(null)
  }, [notice, setOverride])

  const undo = useCallback(async () => {
    const n = notice
    if (n?.kind !== 'done' || !n.canUndo) return
    setNotice(null)
    await remove(n.key, n.requestId)
  }, [notice, remove])

  return useMemo(
    () => ({ overrides, busy, notice, seasons, requestFilm, openSeasons, closeSeasons, seasonsSent, seasonsFailed, cancel, undo, dismissNotice }),
    [overrides, busy, notice, seasons, requestFilm, openSeasons, closeSeasons, seasonsSent, seasonsFailed, cancel, undo, dismissNotice],
  )
}
