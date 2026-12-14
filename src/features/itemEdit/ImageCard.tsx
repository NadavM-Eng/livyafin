// One stored picture of a title: a preview, its size, and move earlier / later (kinds with an order) and Delete.
import type { ImageInfo } from '@jellyfin/sdk/lib/generated-client/models'
import { buildItemImageUrl } from '../../api/images'
import { formatBytes } from '../../lib/format'
import { MaterialIcon } from '../../ui'
import styles from './ItemEdit.module.css'
import { useTranslate } from '../common/useTranslate'
import { WebButton } from '../../ui/web/WebButton'

export function ImageCard({
  baseUrl,
  itemId,
  info,
  position,
  count,
  movable,
  onMove,
  onDelete,
}: {
  baseUrl: string
  itemId: string
  info: ImageInfo
  /** Place among the pictures of its kind (0-based) and how many there are. */
  position: number
  count: number
  movable: boolean
  onMove: (step: -1 | 1) => void
  onDelete: () => void
}) {
  const { t, locale } = useTranslate()
  const url = info.ImageType ? buildItemImageUrl(baseUrl, itemId, info.ImageType, { imageIndex: info.ImageIndex ?? 0, tag: info.ImageTag, maxWidth: 360 }) : null
  const dims = info.Width && info.Height ? `${info.Width} x ${info.Height}` : ''
  const meta = [dims, info.Size ? formatBytes(info.Size, undefined, undefined, locale) : ''].filter(Boolean).join(' · ')
  return (
    <div className={styles.imageCard}>
      <div className={styles.imageFrame}>{url && <img src={url} alt="" loading="lazy" />}</div>
      {meta && <span className={styles.imageMeta} dir="ltr">{meta}</span>}
      <div className={styles.row}>
        {movable && count > 1 && (
          <>
            <WebButton kind="text" label={t('web_item_edit_move_earlier')} disabled={position === 0} onClick={() => onMove(-1)} icon>
              <MaterialIcon name="keyboard_arrow_up" size={22} />
            </WebButton>
            <WebButton kind="text" label={t('web_item_edit_move_later')} disabled={position === count - 1} onClick={() => onMove(1)} icon>
              <MaterialIcon name="keyboard_arrow_down" size={22} />
            </WebButton>
          </>
        )}
        <WebButton kind="text" label={t('delete')} onClick={onDelete} icon>
          <MaterialIcon name="delete" size={22} />
        </WebButton>
      </div>
    </div>
  )
}
