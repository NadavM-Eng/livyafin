import { defaultRangeExtractor, useVirtualizer, type Range } from '@tanstack/react-virtual'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useMusicQueue, type AudioItem } from '../../../stores/musicQueue'
import { useDp } from '../../../theme/scale'
import { FaIcon, lastInput, contextMenuPoint, menuFrom, type MenuAt } from '../../../ui'
import { useTranslate } from '../../common/useTranslate'
import { SongRow } from '../components/SongRow'
import { moveQueue, playIndex } from '../service/musicService'
import styles from './QueueList.module.css'

/** A row's height before it is measured (SongRow with its artist line). */
const ROW_ESTIMATE = 56

export type QueueListProps = {
  /** Where the menu goes: the pointer for a right-click, else dropped from the row or its button; null after a finger. */
  onMenu: (entry: AudioItem, index: number, at: MenuAt | null) => void
  /** keyboard focus entered, or any focus left, the list (the overlay grows to full height while it has keyboard focus) */
  onFocusChange: (focused: boolean) => void
  /** a row with index >= 3 has focus: the button row hides */
  onDeepFocus: (deep: boolean) => void
  onInteract: () => void
  /** the overlay is showing: the list scrolls to the current entry each time it appears */
  visible: boolean
}

/**
 * The Now Playing queue (NowPlayingOverlay.kt:110-245): "Queue" (titleMedium) and one row per entry on
 * surface@50% (r=8dp): number, playing marker (every entry of the playing song id), title / artist, runtime,
 * then ▲ ▼ (disabled at the ends) and ⋮. Rows are keyed per entry; the list opens scrolled to the current one.
 * Only the rows near the visible part are in the page (TanStack Virtual), plus the focused row wherever it is.
 */
export function QueueList({ onMenu, onFocusChange, onDeepFocus, onInteract, visible }: QueueListProps) {
  const { t } = useTranslate()
  const entries = useMusicQueue((s) => s.entries)
  const currentIndex = useMusicQueue((s) => s.currentIndex)
  const currentId = entries[currentIndex]?.id ?? null
  const list = useRef<HTMLDivElement>(null)
  const indexRef = useRef(currentIndex)
  useEffect(() => {
    indexRef.current = currentIndex
  }, [currentIndex])

  const dp = useDp()
  // Two rows stay in the page wherever the list is scrolled: the focused one (its focus would go with it; by entry, so a
  // reorder keeps it), and the first, which Back from deep in the list focuses (NowPlayingPage, as the TV does)
  const [focusedKey, setFocusedKey] = useState<string | null>(null)
  const rangeExtractor = useCallback(
    (r: Range) => {
      const rows = defaultRangeExtractor(r)
      const focused = focusedKey == null ? -1 : entries.findIndex((e) => e.key === focusedKey)
      const keep = [0, focused].filter((i) => i >= 0 && i < entries.length && !rows.includes(i))
      return keep.length ? [...new Set([...rows, ...keep])].sort((a, b) => a - b) : rows
    },
    [focusedKey, entries],
  )
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => list.current,
    estimateSize: () => dp(ROW_ESTIMATE),
    overscan: 6,
    getItemKey: (i) => entries[i]?.key ?? i,
    rangeExtractor,
  })

  // the list opens scrolled to the current entry (rememberLazyListState(initialFirstVisibleItemIndex = currentIndex))
  useEffect(() => {
    if (!visible) return
    const box = list.current
    if (box && !box.contains(document.activeElement) && indexRef.current < virtualizer.options.count) {
      virtualizer.scrollToIndex(indexRef.current, { align: 'start' })
    }
  }, [visible, virtualizer])

  if (entries.length === 0) return <p className={styles.empty}>{t('web_music_no_items')}</p>
  return (
    <>
      <h2 className={styles.title}>{t('queue')}</h2>
      <div
        ref={list}
        className={styles.list}
        role="list"
        onFocus={(e) => {
          // Web: the list grows to full height only when the keyboard brings focus in (the TV's D-pad,
          // NowPlayingOverlay.kt queueHasFocus); after a mouse or finger press it would slide under the pointer
          const row = (e.target as HTMLElement).closest<HTMLElement>('[data-queue-index]')
          setFocusedKey(row?.dataset.queueKey ?? null)
          if (lastInput() === 'keyboard') {
            onFocusChange(true)
            onDeepFocus(Number(row?.dataset.queueIndex ?? 0) >= 3)
          }
          onInteract()
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            setFocusedKey(null)
            onFocusChange(false)
            onDeepFocus(false)
          }
        }}
      >
        <div className={styles.space} style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map(({ index, key, start }) => {
            const entry = entries[index]
            return (
              <div
                key={key}
                ref={virtualizer.measureElement}
                data-index={index}
                className={styles.entry}
                style={{ transform: `translateY(${start}px)` }}
                data-queue-index={index}
                data-queue-key={entry.key}
                role="listitem"
                aria-setsize={entries.length}
                aria-posinset={index + 1}
              >
                <SongRow
                  className={styles.song}
                  indexText={String(index + 1)}
                  title={entry.title}
                  artist={entry.artistNames}
                  runtimeMs={entry.runtimeMs}
                  isPlaying={currentId === entry.id}
                  focusKey={`queue:${entry.key}`}
                  onClick={() => void playIndex(index)}
                  onContextMenu={(e) => {
                    e.preventDefault()
                    onMenu(entry, index, contextMenuPoint(e) ?? menuFrom(e.currentTarget))
                  }}
                  onMore={(button) => onMenu(entry, index, menuFrom(button))}
                  trailingButtons={
                    <>
                      <button
                        type="button"
                        className={styles.move}
                        data-focusable
                        aria-label={t('web_move_up')}
                        data-tip={t('web_move_up')}
                        aria-disabled={index === 0 || undefined}
                        onClick={(e) => {
                          if (index === 0) return
                          // the row, found now: React clears e.currentTarget once the handler returns
                          const row = e.currentTarget.closest<HTMLElement>('[data-queue-index]')
                          moveQueue(index, index - 1)
                          requestAnimationFrame(() => row?.scrollIntoView({ block: 'nearest' }))
                        }}
                      >
                        <FaIcon name="caret_up" />
                      </button>
                      <button
                        type="button"
                        className={styles.move}
                        data-focusable
                        aria-label={t('web_move_down')}
                        data-tip={t('web_move_down')}
                        aria-disabled={index === entries.length - 1 || undefined}
                        onClick={() => {
                          if (index < entries.length - 1) moveQueue(index, index + 1)
                        }}
                      >
                        <FaIcon name="caret_down" />
                      </button>
                    </>
                  }
                />
              </div>
            )
          })}
        </div>
      </div>
    </>
  )
}
