import type { BaseItemDto, BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models'
import { useQueries, useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { qk } from '../../../api/queryKeys'
import { useApi, useSession } from '../../../api/session'
import { submitBackdrop } from '../../../app/backdrop'
import { itemDestination, nav, useNav, type ItemGridState } from '../../../app/nav'
import { usePrefs } from '../../../stores/preferences'
import { ItemRow, LoadingPage, LoadingRow } from '../../../ui'
import { useCardContext } from '../cardAdapters'
import { itemQueryMeta, type ItemDep } from '../../../api/itemCache'
import { isPlayKey, isPlayKeyType } from '../itemKinds'
import { resumeMs } from '../itemMenu'
import { useLinkClick } from '../links'
import { getSuggestions } from '../suggestions'
import { useItemContextMenu } from '../useItemContextMenu'
import { useTranslate } from '../useTranslate'
import { HomeCard, HomeViewMoreCard } from '../HomeCard'
import { HomeHeader } from '../HomeHeader'
import { cardWidthDp, POS_ATTR, viewMoreWidthDp } from '../homeCardLayout'
import { DEFAULT_VIEW_OPTIONS, type HomeRowViewOptions } from '../rowViewOptions'
import { parsePos, ROW_ATTR, useHomeFocus, type HomePos } from '../useHomeFocus'
import { fetchGridPage, type GridRequestParams } from '../../../api/library/gridRequestKinds'
import { recommendedReady, recommendedRowDeps, type RecommendedRow } from '../../../api/library/recommended'
import styles from './RecommendedTab.module.css'
import { focusOnArrival } from '../../../app/shell'

type RowData = { items: BaseItemDto[]; showViewMore: boolean }
type RowView = { titleKey: string; data: RowData | undefined; error: unknown; viewMore: ItemGridState | null }

const HIDE_AFTER_PX = 24

/**
 * The "Recommended" tab (`RecommendedContent` -> `HomePageContent`): the hero header of the focused card
 * above the rows, then the library's rows and a trailing Suggestions row. Empty rows are hidden; a row
 * that fails shows its error in place. The music library's Recommended tab (RecommendedMusic.kt) is the same
 * page with square titled cards, its own Play-key action and its own cache-refresh dependencies.
 */
export function RecommendedTab({
  parentId,
  rows,
  suggestionsKind,
  onScrolled,
  view = DEFAULT_VIEW_OPTIONS,
  onPlayKey,
  deps,
}: {
  parentId: string
  rows: RecommendedRow[]
  suggestionsKind: BaseItemKind
  onScrolled: (scrolled: boolean) => void
  /** `HomeRowViewOptions()` by default: 172dp posters, no titles, series images for episodes. */
  view?: HomeRowViewOptions
  /** TV Play key on a focused card (RecommendedContent onClickPlay); default starts playback of the item. */
  onPlayKey?: (item: BaseItemDto) => void
  /** What a mutation must refresh in the rows; defaults to the row kind's own. */
  deps?: ItemDep[]
}) {
  const { t } = useTranslate()
  const api = useApi()
  const session = useSession()
  const navigate = useNavigate()
  const go = useNav()
  const location = useLocation()
  const limit = usePrefs('homePageItems')
  const showLogo = usePrefs('showLogos')
  const toggles = usePrefs('displayToggles')
  const ctx = useCardContext()
  const linkClick = useLinkClick()
  const menu = useItemContextMenu({ showGoTo: true, showStreamChoices: false, canRemoveContinueWatching: false, canRemoveNextUp: false })

  const queries = useQueries({
    queries: rows.map((row) => ({
      queryKey: qk('browse', 'recommended', parentId, row.titleKey, row.request, { limit }),
      staleTime: 30_000,
      meta: itemQueryMeta(...(deps ?? recommendedRowDeps(row))),
      queryFn: async ({ signal }: { signal: AbortSignal }): Promise<RowData> => {
        const page = await fetchGridPage(api, row, 0, limit, false, signal)
        return { items: page.items, showViewMore: page.items.length >= limit }
      },
    })),
  })
  const suggestions = useQuery({
    queryKey: qk('browse', 'suggestions', parentId, suggestionsKind, { limit }),
    staleTime: 30_000,
    enabled: !!session,
    queryFn: async ({ signal }): Promise<RowData> => {
      const items = await getSuggestions(
        api,
        { serverId: session!.server.id, userId: session!.user.id, parentId, kind: suggestionsKind, count: limit },
        signal,
      )
      return { items, showViewMore: items.length >= limit }
    },
  })

  const views: RowView[] = [
    ...rows.map((row, i) => ({
      titleKey: row.titleKey,
      data: queries[i].data,
      error: queries[i].isError ? queries[i].error : null,
      viewMore: gridState(view.aspectRatio, row.titleKey, { query: row.query }, row.request, queries[i].data?.items.length ?? 0),
    })),
    {
      titleKey: 'suggestions',
      data: suggestions.data,
      error: null,
      viewMore: gridState(view.aspectRatio, 'suggestions', { query: { userId: session?.user.id, ids: (suggestions.data?.items ?? []).map((i) => i.Id) } }, 'items', suggestions.data?.items.length ?? 0),
    },
  ]
  const ready = recommendedReady(queries.map((q) => ({ pending: q.isPending, nonEmpty: (q.data?.items.length ?? 0) > 0 })))

  // ---- header follows the focused / hovered card (TV: focused), else the first card ----
  const [pos, setPos] = useState<HomePos | null>(null)
  const list = useRef<HTMLDivElement | null>(null)
  const onPosition = useCallback((p: HomePos) => setPos((cur) => (cur && cur.row === p.row && cur.col === p.col ? cur : p)), [])
  useHomeFocus(list, onPosition, ready)
  const first = views.findIndex((v) => (v.data?.items.length ?? 0) > 0)
  const headerItem = (pos ? views[pos.row]?.data?.items[pos.col] : undefined) ?? (first >= 0 ? views[first].data?.items[0] : undefined) ?? null
  useEffect(() => {
    if (headerItem) submitBackdrop(headerItem)
  }, [headerItem])

  // ---- first focus: the first card once the rows show (HomePageContent, HomePage.kt:317-336) ----
  // Never steals focus; on Back the shell's focus restore puts the remembered card back over it.
  const autoFocused = useRef(false)
  useEffect(() => {
    if (autoFocused.current || !ready) return
    autoFocused.current = true
    focusOnArrival(() => list.current?.querySelector<HTMLElement>(`[${POS_ATTR}]`))
  }, [ready])

  // ---- tab row collapses once the rows scroll ----
  useEffect(() => {
    const el = list.current
    if (!el) return
    const onScroll = () => onScrolled(el.scrollTop > HIDE_AFTER_PX)
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      el.removeEventListener('scroll', onScroll)
      onScrolled(false)
    }
  }, [ready, onScrolled])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!isPlayKey(e, true)) return
    const p = parsePos((e.target as HTMLElement).closest(`[${POS_ATTR}]`)?.getAttribute(POS_ATTR))
    const item = p ? views[p.row]?.data?.items[p.col] : undefined
    if (!item) return
    e.preventDefault()
    if (onPlayKey) onPlayKey(item)
    else if (item.Id && isPlayKeyType(item.Type)) void navigate(nav.play(item.Id, { t: resumeMs(item) }))
  }

  const nothing = ready && views.every((v) => v.data && v.data.items.length === 0)

  if (!ready) return <LoadingPage />

  return (
    <div className={styles.page}>
      <HomeHeader item={headerItem} showLogo={showLogo} toggles={toggles} />
      <div ref={list} className={styles.rows} onKeyDown={onKeyDown} data-focus-group>
        {nothing && <p className={styles.empty}>{t('no_results')}</p>}
        {views.map((v, rowIndex) => {
          const title = t(v.titleKey)
          if (!v.data) {
            if (v.error) return <LoadingRow key={v.titleKey} title={title} message={v.error instanceof Error ? v.error.message : String(v.error)} error focusable />
            return <LoadingRow key={v.titleKey} title={title} message={t('loading')} focusable />
          }
          const items = v.data.items
          if (items.length === 0) return null
          const count = items.length + (v.data.showViewMore ? 1 : 0)
          return (
            <div key={v.titleKey} className={styles.row} {...{ [ROW_ATTR]: rowIndex }} data-focus-group>
              <ItemRow
                title={title}
                count={count}
                gap={view.spacing}
                itemWidth={(i) => (i < items.length ? cardWidthDp(items[i], view) : viewMoreWidthDp(items[items.length - 1], view))}
                restoreKey={`${location.key}:rec:${parentId}:${v.titleKey}`}
                getItemKey={(i) => (i < items.length ? `${items[i].Id}:${i}` : 'view-more')}
                renderItem={(i) => {
                  if (i >= items.length) {
                    const state = v.viewMore
                    return (
                      <HomeViewMoreCard
                        lastItem={items[items.length - 1]}
                        viewOptions={view}
                        label={t('view_more')}
                        href={nav.grid()}
                        pos={`${rowIndex}:${i}`}
                        onClick={(e) => {
                          e.preventDefault()
                          if (state) go.openGrid(state)
                        }}
                      />
                    )
                  }
                  const item = items[i]
                  const href = itemDestination(item)
                  return (
                    <HomeCard
                      item={item}
                      pos={`${rowIndex}:${i}`}
                      viewOptions={view}
                      ctx={ctx}
                      href={href}
                      onClick={linkClick(href)}
                      menu={menu.cardActions(item)}
                      tabStop={i === 0}
                    />
                  )
                }}
              />
            </div>
          )
        })}
      </div>
      {menu.element}
    </div>
  )
}

/** `onClickViewMore`: an ItemGrid of the row's request starting after the cards the row showed. */
function gridState(aspectRatio: HomeRowViewOptions['aspectRatio'], titleKey: string, params: Omit<GridRequestParams, 'aspectRatio'>, request: string, shown: number): ItemGridState {
  return {
    title: titleKey,
    titleIsKey: true,
    request,
    params: { ...params, aspectRatio } satisfies GridRequestParams,
    initialPosition: shown,
  }
}
