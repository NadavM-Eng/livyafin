// One song of an album's track list or an artist's popular songs: the song row with its number, runtime, queue marker and menu.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo } from 'react'
import { ticksToMs } from '../../../lib/format'
import { useMusicQueue } from '../../../stores/musicQueue'
import { menuFrom } from '../../../ui'
import type { useMusicContextMenu } from '../menu/useMusicContextMenu'
import styles from '../MusicPage.module.css'
import { SongRow } from './SongRow'

export type SongItemProps = {
  song: BaseItemDto
  /** Position in its list (the menu's Play and Remove). */
  index: number
  focusKey: string
  /** The song's artists under its title (an album by various artists). */
  showArtist?: boolean
  menu: ReturnType<typeof useMusicContextMenu>
  onPlay: () => void
}

export function SongItem({ song, index, focusKey, showArtist, menu, onPlay }: SongItemProps) {
  const id = song.Id
  const isPlaying = useMusicQueue((s) => id != null && s.entries[s.currentIndex]?.id === id)
  // the queue by reference, walked only when it changes: the store is written several times a second while playing
  const entries = useMusicQueue((s) => s.entries)
  const isQueued = useMemo(() => id != null && entries.some((e) => e.id === id), [entries, id])
  return (
    <SongRow
      className={styles.song}
      indexText={song.IndexNumber != null ? String(song.IndexNumber) : ''}
      title={song.Name ?? null}
      artist={showArtist ? (song.Artists?.join(', ') ?? null) : null}
      runtimeMs={song.RunTimeTicks != null ? ticksToMs(song.RunTimeTicks) : null}
      isPlaying={isPlaying}
      isQueued={isQueued}
      focusKey={focusKey}
      onClick={onPlay}
      onContextMenu={menu.cardActions(song, { index }).onContextMenu}
      onMore={(button) => menu.open(song, menuFrom(button), { index })}
    />
  )
}
