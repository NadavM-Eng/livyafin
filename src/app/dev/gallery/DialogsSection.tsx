// The gallery's dialogs: the TV kit's Dialog and DialogPopup (TV-look pages) beside the web kit's WebDialog and Confirm (the only confirm); each opens from its button.
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { WebDialog } from '../../../ui/web/WebDialog'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { Field } from '../../../ui/web/Field'
import { TextInput } from '../../../ui/web/TextInput'
import { Button } from '../../../ui/buttons/Button'
import { TextButton } from '../../../ui/buttons/TextButton'
import { MaterialIcon } from '../../../ui/icons/MaterialIcon'
import { Dialog } from '../../../ui/overlays/Dialog'
import { DialogPopup } from '../../../ui/overlays/DialogPopup'
import { GallerySection } from './GallerySection'
import { Opener } from './Opener'
import { Specimen } from './Specimen'
import styles from './GalleryPage.module.css'

const noop = () => {}

export function DialogsSection() {
  const { t } = useTranslation()
  const items = [
    { headline: t('enabled'), selected: true, onSelect: noop },
    { headline: t('disabled'), supporting: t('name'), onSelect: noop },
    { headline: t('delete'), leading: <MaterialIcon name="delete" />, leadingColor: 'var(--c-error)', onSelect: noop },
  ]
  return (
    <GallerySection id="dialogs" title="Dialogs">
      <Specimen
        kit="TV"
        name="Dialog · popup"
        file="src/ui/overlays/Dialog.tsx"
        note="also the frame of the calendar's and requests' dialogs"
        render={() => (
          <Opener name="Dialog">
            {(o) => (
              <Dialog open={o.open} onClose={o.close} label={t('settings')}>
                <h2 className={styles.dialogTitle}>{t('settings')}</h2>
                <p>{t('delete_item')}</p>
                <div className={styles.dialogButtons}>
                  <TextButton onClick={o.close}>{t('cancel')}</TextButton>
                  <Button onClick={o.close}>{t('save')}</Button>
                </div>
              </Dialog>
            )}
          </Opener>
        )}
      />
      <Specimen
        kit="TV"
        name="DialogPopup"
        file="src/ui/overlays/DialogPopup.tsx"
        note="choices of a Settings row"
        render={() => <Opener name="DialogPopup">{(o) => <DialogPopup open={o.open} title={t('subtitles')} items={items} onClose={o.close} />}</Opener>}
      />
      {(['normal', 'form'] as const).map((size) => (
        <Specimen
          key={size}
          kit="web"
          name={`WebDialog · ${size}`}
          file="src/ui/web/WebDialog.tsx"
          note="with Field and DialogButtons"
          render={() => (
            <Opener name={`WebDialog-${size}`}>
              {(o) => (
                <WebDialog
                  open={o.open}
                  onClose={o.close}
                  title={t('settings')}
                  icon={size === 'normal' ? 'info' : undefined}
                  size={size}
                  buttons={
                    <DialogButtons>
                      <WebButton kind="text" onClick={o.close}>
                        {t('cancel')}
                      </WebButton>
                      <WebButton kind="primary" onClick={o.close}>
                        {t('save')}
                      </WebButton>
                    </DialogButtons>
                  }
                >
                  <Field label={t('username')} help={t('name')}>
                    <TextInput value={t('username')} onChange={noop} label={t('username')} width="full" />
                  </Field>
                </WebDialog>
              )}
            </Opener>
          )}
        />
      ))}
      {(['default', 'danger'] as const).map((tone) => (
        <Specimen
          key={tone}
          kit="web"
          name={`Confirm · ${tone}`}
          file="src/ui/web/Confirm.tsx"
          render={() => (
            <Opener name={`Confirm-${tone}`}>
              {(o) => (
                <Confirm
                  open={o.open}
                  tone={tone}
                  typedConfirm={tone === 'danger' ? { phrase: t('library'), label: t('name') } : undefined}
                  title={tone === 'danger' ? t('delete') : t('confirm')}
                  body={t('delete_item')}
                  cancelLabel={t('cancel')}
                  confirmLabel={tone === 'danger' ? t('delete') : t('confirm')}
                  onCancel={o.close}
                  onConfirm={o.close}
                />
              )}
            </Opener>
          )}
        />
      ))}
    </GallerySection>
  )
}
