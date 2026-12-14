import { useTranslation } from 'react-i18next'
import { Button, Dialog, Slider } from '../../ui'
import { DEFAULT_FILTER, FILTER_SLIDERS, type ImageFilter } from './slideshowModel'
import styles from './ImageFilterDialog.module.css'

export type ImageFilterDialogProps = {
  filter: ImageFilter
  /** "Save for album" is offered when the slideshow has an album (always on the web route). */
  showSaveAlbum: boolean
  onChange: (f: ImageFilter) => void
  onSave: () => void
  onSaveAlbum: () => void
  onClose: () => void
}

/**
 * `ImageFilterDialog` + `ImageFilterSliders` (W/ui/slideshow/ImageFilterSliders.kt): a panel at the top end, 40%
 * of the screen wide, secondaryContainer@40% with no dim. Rows: label (96dp), slider 0-200 with wrap-around, value
 * (48dp); red / green / blue sliders are tinted. Buttons: Save, Save for album, Reset (defaults, not saved).
 * The shared Dialog closes it on Escape, Back and a press beside it (that press lands on the dialog's backdrop, so
 * the slideshow behind takes no tap from it), moves focus to the first slider and gives it back on close.
 */
export function ImageFilterDialog({ filter, showSaveAlbum, onChange, onSave, onSaveAlbum, onClose }: ImageFilterDialogProps) {
  const { t } = useTranslation()
  return (
    // no dim, and its own 40% secondaryContainer: the class draws the background, not the dialog's surface colour.
    // phoneSheet off: on phones too it stays a panel at the top end, over the photo.
    <Dialog open onClose={onClose} variant="basic" scrim={false} phoneSheet={false} label={t('filter')} className={styles.dialog} style={{ background: undefined }}>
      <div className={styles.content} data-slideshow-filter>
        {FILTER_SLIDERS.map((s) => (
          <div key={s.key} className={styles.row}>
            <span className={styles.label}>{t(s.labelKey)}</span>
            <Slider
              className={s.tint ? `${styles.slider} ${styles[s.key]}` : styles.slider}
              value={filter[s.key]}
              min={0}
              max={200}
              step={1}
              wrapAround
              label={t(s.labelKey)}
              valueText={`${filter[s.key]}%`}
              onChange={(v) => onChange({ ...filter, [s.key]: v })}
            />
            <span className={styles.value}>{filter[s.key]}%</span>
          </div>
        ))}
        <div className={styles.buttons}>
          <Button onClick={onSave}>{t('save')}</Button>
          {showSaveAlbum && <Button onClick={onSaveAlbum}>{t('save_for_album')}</Button>}
          <Button onClick={() => onChange(DEFAULT_FILTER)}>{t('reset')}</Button>
        </div>
      </div>
    </Dialog>
  )
}
