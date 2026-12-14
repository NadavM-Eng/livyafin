import { ErrorMessage, LoadingPage } from '../../ui'
import { useImageResolver } from '../common/imageResolver'
import { useTranslate } from '../common/useTranslate'
import { MusicButtons } from './components/MusicButtons'
import { MusicHeader } from './components/MusicHeader'
import { useMusicItem } from './data/musicQueries'
import { useMusicContextMenu } from './menu/useMusicContextMenu'
import styles from './MusicPage.module.css'
import { setQueue } from './service/musicService'

export type SongPageProps = {
  /** AUDIO item id (a song without an album; songs with one open their album page) */
  itemId: string
}

/** `SongDetailsPage` (W/ui/detail/music/SongDetailsPage.kt): album-style header and the buttons minus Shuffle. */
export function SongPage({ itemId }: SongPageProps) {
  const { t } = useTranslate()
  const image = useImageResolver()
  const songQ = useMusicItem(itemId)
  const song = songQ.data
  const menu = useMusicContextMenu({ pageItemId: itemId })
  if (songQ.isError) return <ErrorMessage title={t('error')} detail={songQ.error?.message} />
  if (!song) return <LoadingPage delayMs={300} label={t('loading')} />
  return (
    <div className={styles.page}>
      <div className={styles.top} data-focus-scroll-anchor>
        <MusicHeader item={song} imageUrl={image(song, 'Primary', { widthDp: 320 })} />
        <MusicButtons item={song} menu={menu} showShuffle={false} onPlay={() => void setQueue([song], false)} />
      </div>
      {menu.element}
    </div>
  )
}
