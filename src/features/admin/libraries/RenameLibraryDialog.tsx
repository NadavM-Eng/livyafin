// The Rename dialog of a library's page: the new name (not empty, not another library's), and the note that renaming starts a scan. The page runs the rename itself.
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { LineIcon } from '../../../ui/web/LineIcon'
import { TextInput } from '../../../ui/web/TextInput'
import styles from './Library.module.css'
import { Field } from '../../../ui/web/Field'

export function RenameLibraryDialog({ open, name, value, onChange, taken, busy, onClose, onCancel, onRename }: { open: boolean; name: string; value: string; onChange: (v: string) => void; taken: boolean; busy: boolean; onClose: () => void; onCancel: () => void; onRename: () => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog
      open={open}
      onClose={onClose}
      title={t('web_admin_library_rename_title', { p1: name })}
      busy={busy}
      marker="admin-rename-library"
      buttons={
        <>
          <WebButton kind="text" disabled={busy} onClick={onCancel}>
            {t('web_admin_kit_cancel')}
          </WebButton>
          <WebButton kind="primary" loading={busy} disabled={taken || value.trim() === '' || value.trim() === name} onClick={onRename} data-admin-rename-library-go>
            {t('web_admin_library_rename_go')}
          </WebButton>
        </>
      }
    >
      <Field label={t('web_admin_library_new_name')} error={taken && t('web_admin_libraries_name_taken')}>
        <TextInput value={value} onChange={onChange} label={t('web_admin_library_new_name')} width="full" invalid={taken || value.trim() === ''} maxLength={80} autoFocus name="library-name" />
      </Field>
      <p className={styles.dialogWarn}>
        <LineIcon name="warn" size={18} />
        <span>{t('web_admin_library_rename_scan_note')}</span>
      </p>
    </WebDialog>
  )
}
