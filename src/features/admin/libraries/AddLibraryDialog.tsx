// The "Add a library" dialog (board P-AddLibrary): content type, display name, folders picked from the server's disks; a library with folders is scanned at once, its page opens next.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAddLibrary, useAvailableOptions, useVirtualFolders, type PathInfo } from '../api/libraries'
import { useFolderFetchers } from '../api/server'
import { describeAdminError } from '../api/useAdminMutation'
import { WebButton } from '../../../ui/web/WebButton'
import { FolderBrowser } from '../ui/FolderBrowser'
import { RowAction } from '../../../ui/web/FormRow'
import { TextInput } from '../../../ui/web/TextInput'
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { FieldError } from '../../../ui/web/FieldError'
import { Field } from '../../../ui/web/Field'
import styles from './LibraryDialogs.module.css'
import { defaultLibraryOptions, NEW_LIBRARY_TYPES, typeKey, type NewLibraryType } from './librariesModel'
import { WebDialog } from '../../../ui/web/WebDialog'
import { normaliseId } from '../api/ids'
import { nameTaken } from '../../../lib/names'

export function AddLibraryDialog({ open, onClose, onAdded }: { open: boolean; onClose: () => void; onAdded: (itemId: string | null) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_libraries_add_title')} size="wide">
      {open && <AddLibraryForm onClose={onClose} onAdded={onAdded} />}
    </WebDialog>
  )
}

function AddLibraryForm({ onClose, onAdded }: { onClose: () => void; onAdded: (itemId: string | null) => void }) {
  const { t } = useTranslation()
  const folders = useVirtualFolders()
  const add = useAddLibrary()
  const fetchers = useFolderFetchers()
  const [type, setType] = useState<NewLibraryType>('movies')
  const available = useAvailableOptions(type, true)
  const [name, setName] = useState<string | null>(null)
  const [paths, setPaths] = useState<PathInfo[]>([])
  const [error, setError] = useState<string | null>(null)
  const shownName = name ?? t(typeKey(type))
  const trimmed = shownName.trim()
  const taken = nameTaken(trimmed, (folders.data ?? []).map((f) => f.Name))

  const submit = () => {
    if (!trimmed || taken || add.isPending || !available.data) return
    setError(null)
    add.mutate(
      { name: trimmed, type, paths, options: defaultLibraryOptions(available.data) },
      {
        onSuccess: async () => {
          const fresh = await folders.refetch()
          const created = fresh.data?.find((f) => f.Name === trimmed)
          onClose()
          onAdded(normaliseId(created?.ItemId))
        },
        onError: (e) => setError(t('web_admin_libraries_add_failed', { p1: describeAdminError(e) })),
      },
    )
  }

  return (
    <div className={form.form} data-admin-add-library>
      <div className={form.field}>
        <span className={form.label} id="add-library-type">
          {t('web_admin_libraries_content_type')}
        </span>
        <div className={styles.types} role="radiogroup" aria-labelledby="add-library-type">
          {NEW_LIBRARY_TYPES.map((ty) => (
            <button key={ty} type="button" role="radio" aria-checked={type === ty} className={styles.type} onClick={() => setType(ty)} data-focusable data-admin-library-type={ty}>
              {t(typeKey(ty))}
            </button>
          ))}
        </div>
      </div>
      <Field label={t('web_admin_libraries_display_name')} error={taken && t('web_admin_libraries_name_taken')}>
        <TextInput value={shownName} onChange={setName} label={t('web_admin_libraries_display_name')} width={600} invalid={taken} maxLength={80} name="name" />
      </Field>
      <div className={form.field}>
        <span className={form.label}>{t('web_admin_libraries_folders')}</span>
        {paths.length === 0 ? (
          <span className={form.help}>{t('web_admin_libraries_no_folders_yet')}</span>
        ) : (
          <ul className={styles.paths}>
            {paths.map((p) => (
              <li key={p.Path} className={styles.pathRow}>
                <span dir="ltr" className={styles.mono}>
                  {p.Path}
                  {p.NetworkPath && <span className={styles.muted}> · {p.NetworkPath}</span>}
                </span>
                <RowAction danger onClick={() => setPaths((list) => list.filter((x) => x.Path !== p.Path))}>
                  {t('web_admin_libraries_remove')}
                </RowAction>
              </li>
            ))}
          </ul>
        )}
        <FolderBrowser
          fetchDirectory={fetchers.fetchDirectory}
          fetchDrives={fetchers.fetchDrives}
          networkPath
          actionLabel={t('web_admin_libraries_add_folder')}
          onPick={(path, networkPath) => setPaths((list) => (list.some((x) => x.Path === path) ? list : [...list, { Path: path, ...(networkPath ? { NetworkPath: networkPath } : {}) }]))}
        />
      </div>
      {error && <FieldError>{error}</FieldError>}
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" disabled={!trimmed || taken || add.isPending || !available.data} onClick={submit} data-admin-add-library-submit>
          {t('web_admin_libraries_add')}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
