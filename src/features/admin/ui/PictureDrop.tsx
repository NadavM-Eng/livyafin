// The picture field (components sheet K-Controls "Pictures"): a dashed drop zone with "Choose a file" in place of the browser's file button, lit while a file is dragged over it, the picture once one is chosen, and the reason when the file is not a picture we take.
import clsx from 'clsx'
import { useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { LineIcon } from '../../../ui/web/LineIcon'
import styles from './PictureDrop.module.css'
import { useFilePicker } from '../../../ui/lib/useFilePicker'

export const PICTURE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

/** Null when the file is a picture we take, otherwise why not (a text key and its value). */
export function pictureProblem(file: { type: string; name: string }): { key: string; p1: string } | null {
  return (PICTURE_TYPES as readonly string[]).includes(file.type) ? null : { key: 'web_admin_kit_picture_wrong', p1: file.name }
}

export interface PictureDropProps {
  /** The picture to show (an object URL of the chosen file, or the server's image); empty shows the drop zone. */
  preview?: string | null
  onFile: (file: File) => void
  /** A line under the zone (the size the picture should have). */
  hint?: string
  /** The zone's shape: wide (16:9), poster (2:3) or square. */
  shape?: 'wide' | 'poster' | 'square'
  className?: string
  style?: CSSProperties
  marker?: string
}

export function PictureDrop({ preview, onFile, hint, shape = 'wide', className, style, marker }: PictureDropProps) {
  const { t } = useTranslation()
  const [over, setOver] = useState(false)
  const [problem, setProblem] = useState<{ key: string; p1: string } | null>(null)
  const take = (file: File | undefined) => {
    if (!file) return
    const p = pictureProblem(file)
    setProblem(p)
    if (!p) onFile(file)
  }
  const picker = useFilePicker(PICTURE_TYPES.join(','), take)
  return (
    <div className={clsx(styles.field, className)} style={style}>
      <div
        className={clsx(styles.zone, over && styles.over, preview && styles.set, problem && styles.bad)}
        data-shape={shape}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          take(e.dataTransfer.files[0])
        }}
        data-admin-picture-drop={marker ?? ''}
      >
        {preview ? (
          <img className={styles.preview} src={preview} alt="" />
        ) : (
          <>
            <LineIcon name="picture" size={22} />
            <span className={styles.prompt}>{t(over ? 'web_admin_kit_picture_drop_now' : 'web_admin_kit_picture_drop')}</span>
            <WebButton kind="outline" onClick={picker.open} data-admin-picture-choose>
              {t('web_admin_kit_picture_choose')}
            </WebButton>
          </>
        )}
        {/* the file chooser itself: hidden, opened by our button */}
        <input {...picker.props} data-admin-picture-input />
      </div>
      {preview && (
        <WebButton kind="text" onClick={picker.open} data-admin-picture-choose>
          {t('web_admin_kit_picture_another')}
        </WebButton>
      )}
      {problem ? (
        <span className={styles.error} role="alert">
          <LineIcon name="error" size={16} />
          {t(problem.key, { p1: problem.p1 })}
        </span>
      ) : (
        hint && <span className={styles.hint}>{hint}</span>
      )}
    </div>
  )
}
