// The one "Refresh metadata" dialog (owner, d11): a title's menu, the item editor and the admin library page open it; three modes, picture options when they apply, and a second check with the count before anything that rewrites a whole library.
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { refreshItem, REFRESH_KINDS, type RefreshKind } from '../../api/itemRefresh'
import { useApi } from '../../api/session'
import { toast } from '../../app/toast'
import { Button, Dialog, ListItem, SelectedDot, SwitchItem, TextButton } from '../../ui'
import styles from './RefreshDialog.module.css'
import { useShokoGuard } from './useShokoGuard'
import { Confirm } from '../../ui/web/Confirm'

export interface RefreshTarget {
  id: string
  name: string
  /** A whole library: its number of titles, said in the extra check before a refresh that rewrites it. */
  libraryCount?: number
  /** The title comes from Shoko (isShokoTitle): Replace all first checks that Shoko answers. */
  shoko?: boolean
}

/** Opened while `target` is set; refreshed titles come back through the server's live updates. */
export function RefreshDialog({ target, onClose }: { target: RefreshTarget; onClose: () => void }) {
  const { t } = useTranslation()
  const api = useApi()
  const [kind, setKind] = useState<RefreshKind>('missing')
  const [images, setImages] = useState(false)
  const [trickplay, setTrickplay] = useState(false)
  const [check, setCheck] = useState(false)
  const shoko = useShokoGuard()
  const run = useMutation({
    mutationFn: () => refreshItem(api, target.id, { kind, replaceImages: images, replaceTrickplay: trickplay }),
    onSuccess: () => toast(t('web_item_edit_refresh_started')),
    onError: () => toast(t('web_item_edit_refresh_failed'), { long: true }),
  })
  // what the chosen refresh rewrites (security review d11: pictures and trickplay load the server for hours too)
  const rewrites = kind === 'scan' ? [] : [kind === 'replaceAll' && 'metadata', images && 'images', trickplay && 'trickplay'].filter((x): x is string => !!x)
  const start = () => {
    if (rewrites.length > 0 && target.libraryCount != null && !check) return setCheck(true)
    const go = () => {
      run.mutate()
      onClose()
    }
    if (kind === 'replaceAll') void shoko.guard(target.shoko === true, go)
    else go()
  }

  if (shoko.element) return shoko.element

  if (check) {
    const count = target.libraryCount ?? 0
    return (
      <Confirm
        open
        tone="danger"
        title={t('web_refresh_library_title', { p1: target.name })}
        body={rewrites.map((r) => t(`web_refresh_library_${r}`)).join('\n')}
        cancelLabel={t('cancel')}
        confirmLabel={t('web_refresh_library_go', { count })}
        onCancel={() => setCheck(false)}
        onConfirm={start}
      />
    )
  }
  return (
    <Dialog open onClose={onClose} variant="basic" elevation={1} label={t('web_item_edit_refresh')}>
      <div className={styles.column} data-refresh-dialog>
        <div>
          <p className={styles.title}>{t('web_item_edit_refresh')}</p>
          <p className={styles.name} dir="auto">
            {target.name}
          </p>
        </div>
        <div role="radiogroup" aria-label={t('web_item_edit_refresh_mode')} className={styles.list}>
          {REFRESH_KINDS.map((k) => (
            <ListItem
              key={k}
              dense
              noScale
              role="radio"
              checked={kind === k}
              leading={<SelectedDot selected={kind === k} />}
              headline={t(`web_item_edit_refresh_${k}`)}
              supporting={k === 'replaceAll' ? t('web_refresh_overwrites') : undefined}
              onClick={() => setKind(k)}
            />
          ))}
        </div>
        {kind !== 'scan' && (
          <div className={styles.list}>
            {/* the empty dot slot lines the labels up with the modes above (designer, d11) */}
            <SwitchItem
              dense
              noScale
              checked={images}
              onChange={setImages}
              leading={<SelectedDot selected={false} />}
              headline={t('web_item_edit_replace_images')}
              supporting={images ? t('web_refresh_images_note') : undefined}
            />
            <SwitchItem dense noScale checked={trickplay} onChange={setTrickplay} leading={<SelectedDot selected={false} />} headline={t('web_refresh_replace_trickplay')} />
          </div>
        )}
        <div className={styles.buttons}>
          <TextButton onClick={onClose}>{t('cancel')}</TextButton>
          <Button onClick={start} disabled={run.isPending || shoko.checking}>
            {t('web_item_edit_refresh_now')}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
