import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { Fragment, useEffect, useMemo, useRef } from 'react'
import { submitBackdrop } from '../../app/backdrop'
import { withCount } from '../../i18n'
import { ErrorMessage, LoadingPage } from '../../ui'
import { useImageResolver } from '../common/imageResolver'
import { useTranslate } from '../common/useTranslate'
import { MusicButtons } from './components/MusicButtons'
import { MusicCardRow } from './components/MusicCardRow'
import { MusicHeader } from './components/MusicHeader'
import { SongItem } from './components/SongItem'
import { useSpecialFeatures } from '../common/specialFeatures'
import { useAlbumBackdropItem, useAlbumSongs, useMusicItem, useMusicVideos, useSimilar } from './data/musicQueries'
import { useMusicContextMenu } from './menu/useMusicContextMenu'
import styles from './MusicPage.module.css'
import { discGroups, isVariousArtists } from './musicText'
import { playItem, setQueueFromSource } from './service/musicService'

export type AlbumPageProps = {
  /** MUSIC_ALBUM item id */
  itemId: string
  /** `initialSongId`: scroll to and focus this song (a song card's destination) */
  initialSongId?: string | null
}

/**
 * `AlbumDetailsPage` (W/ui/detail/music/AlbumDetailsPage.kt): header, music buttons, "Songs (N)" and the
 * track list (75% wide, centred), then Music videos, Extras and More like this rows.
 */
export function AlbumPage({ itemId, initialSongId }: AlbumPageProps) {
  const { t } = useTranslate()
  const image = useImageResolver()
  const albumQ = useMusicItem(itemId)
  const album = albumQ.data
  const songsQ = useAlbumSongs(itemId)
  const songs = useMemo(() => songsQ.data ?? [], [songsQ.data])
  const artistIds = useMemo(() => (album?.AlbumArtists ?? []).map((a) => a.Id).filter((x): x is string => !!x), [album])
  const similarQ = useSimilar(album ? itemId : null, artistIds)
  const videosQ = useMusicVideos({ albumId: itemId })
  const extrasQ = useSpecialFeatures(itemId)
  const backdropQ = useAlbumBackdropItem(album)
  const various = album ? isVariousArtists(album) : false
  const groups = useMemo(() => discGroups(songs), [songs])
  const scrolled = useRef(false)

  // the album's own backdrop, else one of its album artists'
  useEffect(() => {
    if (backdropQ.isSuccess) submitBackdrop(backdropQ.data)
  }, [backdropQ.isSuccess, backdropQ.data])

  // initialSongId: bring the song into view and focus it once
  useEffect(() => {
    if (scrolled.current || !initialSongId || songs.length === 0) return
    scrolled.current = true
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(`[data-focus-key="album-song:${CSS.escape(initialSongId)}"]`)
      el?.scrollIntoView({ block: 'center' })
      el?.focus({ preventScroll: true })
    })
  }, [initialSongId, songs.length])

  const menu = useMusicContextMenu({
    pageItemId: itemId,
    // songs of this album: play the album from that song; other cards play the pressed item (MU-5)
    onPlay: (index, item) => (item.Type === 'Audio' && item.AlbumId === itemId ? void setQueueFromSource({ kind: 'album', id: itemId }, index, false) : void playItem(item)),
  })

  if (albumQ.isError) return <ErrorMessage title={t('error')} detail={albumQ.error?.message} />
  if (!album) return <LoadingPage delayMs={300} label={t('loading')} />

  const coverUrl = image(album, 'Primary', { widthDp: 320 })
  const play = (index: number, shuffle: boolean) => void setQueueFromSource({ kind: 'album', id: itemId }, index, shuffle)

  const songRow = (song: BaseItemDto, index: number) => (
    <SongItem key={song.Id} song={song} index={index} focusKey={`album-song:${song.Id}`} showArtist={various} menu={menu} onPlay={() => play(index, false)} />
  )

  return (
    <div className={styles.page}>
      <div className={styles.top} data-focus-scroll-anchor>
        <MusicHeader item={album} imageUrl={coverUrl} />
        <MusicButtons item={album} menu={menu} onPlay={(shuffle) => play(0, shuffle)} />
      </div>
      <h2 className={styles.sectionTitle}>{withCount(t('songs'), songs.length)}</h2>
      {songsQ.isPending ? (
        <LoadingPage delayMs={300} label={t('loading')} className={styles.inlineLoading} />
      ) : (
        <div className={styles.songs} role="list">
          {groups.length > 1
            ? groups.map((g) => (
                <Fragment key={g.disc ?? 'none'}>
                  <h3 className={styles.disc}>{g.disc != null ? t('web_music_disc', { p1: g.disc }) : ''}</h3>
                  {g.items.map(({ item, index }) => songRow(item, index))}
                </Fragment>
              ))
            : songs.map((s, i) => songRow(s, i))}
        </div>
      )}
      <div className={styles.rows}>
        <MusicCardRow
          title={t('music_videos')}
          items={videosQ.data ?? []}
          shape="item"
          overlays
          restoreKey={`album-videos-${itemId}`}
          focusKeyPrefix="album-video"
        />
        <MusicCardRow title={t('extras_title')} items={extrasQ.data ?? []} shape="item" restoreKey={`album-extras-${itemId}`} focusKeyPrefix="album-extra" />
        <MusicCardRow
          title={t('more_like_this')}
          items={similarQ.data ?? []}
          shape="square"
          menu={(item, index) => menu.cardActions(item, { index, showGoTo: true })}
          restoreKey={`album-similar-${itemId}`}
          focusKeyPrefix="album-similar"
        />
      </div>
      {menu.element}
    </div>
  )
}
