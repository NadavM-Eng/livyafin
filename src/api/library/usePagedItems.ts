// Sparse paged list (W/util/RequestPager.kt + ApiRequestPager.kt): page 0 is fetched with the total count,
// the list reports `total` slots at once and later pages load when their slots are rendered. Each page is
// its own TanStack query, so item patches (favorite/watched) reach it and Back finds it in the cache.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { keepPreviousData, useQueries, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { itemQueryMeta, type ItemDep } from '../itemCache'
import { staleBefore, useVisitStart } from './visit'

export type Page = { items: BaseItemDto[]; total: number | null }

/** What a grid shows for a given sort / filter (CollectionFolderViewModel.createPager). */
export type GridSource = {
  key: readonly unknown[]
  fetchPage: PageFetcher
  pageSize?: number
  deps?: ItemDep[]
  /** `positionOfLetter`; absent = no letter jump (`/Persons`). */
  letterIndex?: (letter: string, total: number) => Promise<number>
}

export type PageFetcher = (startIndex: number, limit: number, withTotal: boolean, signal: AbortSignal) => Promise<Page>

/** Upstream keeps 8 pages in its Guava cache; pages outside it are refetched (here: read from the query cache). */
const LIVE_PAGES = 8
/** Pages stay cached this long after the grid unmounts (Back within the session reuses them). */
const GC_MS = 30 * 60_000

export type PagedItems = {
  status: 'pending' | 'error' | 'success'
  error: unknown
  /** Slot count (server total), 0 while loading. */
  total: number
  /** The item at `index`, or undefined while its page loads (also requests that page). */
  get: (index: number) => BaseItemDto | undefined
  /** Peek without requesting the page. */
  peek: (index: number) => BaseItemDto | undefined
  /** Loads the page holding `index` (Random button) and resolves with the item. */
  fetchAt: (index: number) => Promise<BaseItemDto | undefined>
  /** Loads page `n` and resolves with its items (the photo viewer looks for its photo page by page). */
  page: (n: number) => Promise<BaseItemDto[]>
  /** The query key prefix of every page. */
  keyPrefix: readonly unknown[]
}

export function usePagedItems(opts: {
  /** Identifies the request (sort, filter, parent...): `qk(...)`-based. */
  key: readonly unknown[]
  fetchPage: PageFetcher
  pageSize?: number
  enabled?: boolean
  deps?: ItemDep[]
  /**
   * Default true: Back reuses the cached pages and a new visit refetches pages cached before it (upstream: a new view
   * model). false: the app's usual staleness instead, for a page that rewrites its address as it goes (the photo
   * viewer, where every rewrite is a new history entry).
   */
  perVisit?: boolean
  /** The previous key's first page stays shown while the new one loads (a detail page's sort or filter change). */
  keepPrevious?: boolean
}): PagedItems {
  const { key, fetchPage, pageSize = 100, enabled = true, deps = ['deleted'], perVisit = true, keepPrevious = false } = opts
  const visitStart = useVisitStart()
  const qc = useQueryClient()
  // without it the client's default staleness applies
  const fresh = useMemo(() => (perVisit ? { staleTime: staleBefore(visitStart) } : {}), [perVisit, visitStart])
  const keyStr = JSON.stringify(key)
  const fetchRef = useRef(fetchPage)
  useEffect(() => {
    fetchRef.current = fetchPage
  })
  // the same tags give the same meta (the stable `page` below depends on it), whatever the array's identity
  const depsKey = deps.join()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const meta = useMemo(() => itemQueryMeta(...deps), [depsKey])

  const pageKey = useCallback((p: number) => [...(JSON.parse(keyStr) as unknown[]), 'page', pageSize, p] as const, [keyStr, pageSize])

  const first = useQuery({
    queryKey: pageKey(0),
    enabled,
    placeholderData: keepPrevious ? keepPreviousData : undefined,
    ...fresh,
    gcTime: GC_MS,
    meta,
    queryFn: ({ signal }) => fetchRef.current(0, pageSize, true, signal),
  })
  const total = first.data ? (first.data.total ?? first.data.items.length) : 0

  // Pages wanted by the rendered slots, most recent last.
  const [wanted, setWanted] = useState<number[]>([])
  // A new request starts with no pages wanted, in the same render: the old page numbers never query the new key.
  const [wantedFor, setWantedFor] = useState(keyStr)
  if (wantedFor !== keyStr) {
    setWantedFor(keyStr)
    setWanted([])
  }
  const pending = useRef(new Set<number>())
  const scheduled = useRef(false)
  useEffect(() => pending.current.clear(), [keyStr])

  const request = useCallback((page: number) => {
    if (page <= 0 || pending.current.has(page)) return
    pending.current.add(page)
    if (scheduled.current) return
    scheduled.current = true
    // called while rendering the grid: update state afterwards
    queueMicrotask(() => {
      scheduled.current = false
      const add = [...pending.current]
      pending.current.clear()
      setWanted((cur) => {
        const next = cur.filter((p) => !add.includes(p)).concat(add)
        return next.length > LIVE_PAGES ? next.slice(next.length - LIVE_PAGES) : next
      })
    })
  }, [])

  const pages = useQueries({
    queries: wanted.map((p) => ({
      queryKey: pageKey(p),
      enabled: enabled && !!first.data,
      ...fresh,
      gcTime: GC_MS,
      meta,
      queryFn: ({ signal }: { signal: AbortSignal }) => fetchRef.current(p * pageSize, pageSize, false, signal),
    })),
  })

  // Rebuilt every render (cheap); the grid re-renders whenever a page arrives.
  const byPage = new Map<number, BaseItemDto[]>()
  if (first.data) byPage.set(0, first.data.items)
  wanted.forEach((p, i) => {
    const d = pages[i]?.data
    if (d) byPage.set(p, d.items)
  })

  const slot = (index: number) => {
    const p = Math.floor(index / pageSize)
    return { p, i: index - p * pageSize }
  }

  const peek = (index: number) => {
    const { p, i } = slot(index)
    return (byPage.get(p) ?? qc.getQueryData<Page>(pageKey(p))?.items)?.[i]
  }

  const get = (index: number) => {
    const { p, i } = slot(index)
    const live = byPage.get(p)
    if (live) return live[i]
    // a page already wanted is on its way: asking again would set a new `wanted` and render again, over and over
    // until it arrives (30 to 50 grid renders per page, which cost the photo pages' window scroll frames)
    if (!wanted.includes(p)) request(p)
    return qc.getQueryData<Page>(pageKey(p))?.items[i]
  }

  const page = useCallback(
    async (p: number) =>
      (
        await qc.fetchQuery<Page>({
          queryKey: pageKey(p),
          ...fresh,
          gcTime: GC_MS,
          meta,
          queryFn: ({ signal }) => fetchRef.current(p * pageSize, pageSize, p === 0, signal),
        })
      ).items,
    [qc, pageKey, fresh, meta, pageSize],
  )
  const fetchAt = useCallback(async (index: number) => (await page(Math.floor(index / pageSize)))[index % pageSize], [page, pageSize])

  return {
    status: first.status,
    error: first.error,
    total,
    get,
    peek,
    fetchAt,
    page,
    keyPrefix: useMemo(() => JSON.parse(keyStr) as unknown[], [keyStr]),
  }
}
