// A library's folders panel (board P-Library): each folder with its network share path (Jellyfin 10.x), Remove with a confirmation, and Add folder through the server's folder browser.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAddFolder, useRemoveFolder } from '../api/libraries'
import { useFolderFetchers } from '../api/server'
import type { DraftPart } from '../api/useDraft'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { WebDialog } from '../../../ui/web/WebDialog'
import { FolderBrowser } from '../ui/FolderBrowser'
import { RowAction } from '../../../ui/web/FormRow'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { Panel } from '../ui/Panel'
import { TextInput } from '../../../ui/web/TextInput'
import styles from './Library.module.css'
import form from '../../../ui/web/DialogForm.module.css'
import { BlockEmpty } from '../ui/BlockStates'

export function LibraryFoldersPanel({ name, locations, network, supportsNetwork }: { name: string; locations: readonly string[]; network: DraftPart<Record<string, string>>; supportsNetwork: boolean }) {
  const { t } = useTranslation()
  const addFolder = useAddFolder()
  const removeFolder = useRemoveFolder()
  const fetchers = useFolderFetchers()
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState<string | null>(null)
  return (
    <Panel
      name="folders"
      title={t('web_admin_library_folders')}
      end={
        <WebButton kind="text" onClick={() => setAdding(true)} className={styles.headAction} data-admin-action="add-folder">
          <LineIcon name="plus" />
          {t('web_admin_library_add_folder')}
        </WebButton>
      }
    >
      {locations.length === 0 ? (
        <BlockEmpty text={t('web_admin_libraries_no_folders_yet')} />
      ) : (
        <div className={styles.folders} role="table" aria-label={t('web_admin_library_folders')}>
          <div className={styles.folderHead} role="row">
            <span role="columnheader">{t('web_admin_libraries_folder')}</span>
            {supportsNetwork && <span role="columnheader">{t('web_admin_libraries_network_path_optional')}</span>}
          </div>
          {locations.map((loc) => (
            <div key={loc} className={styles.folderRow} role="row" data-admin-folder={loc} data-admin-row>
              <span role="cell" className={styles.mono} dir="ltr">
                {loc}
              </span>
              {supportsNetwork && (
                <span role="cell">
                  <TextInput value={network.value[loc] ?? ''} onChange={(v) => network.set(loc, v)} label={t('web_admin_libraries_network_path')} width={260} mono />
                </span>
              )}
              <span role="cell" className={styles.folderEnd}>
                <RowAction danger onClick={() => setRemoving(loc)} name="remove-folder">
                  {t('web_admin_libraries_remove')}
                </RowAction>
              </span>
            </div>
          ))}
        </div>
      )}
      <Confirm
        open={removing != null}
        tone="danger"
        title={t('web_admin_library_remove_folder_title', { p1: removing ?? '', p2: name })}
        body={t('web_admin_library_remove_folder_body')}
        confirmLabel={t('web_admin_library_remove_folder_confirm')}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const path = removing
          setRemoving(null)
          if (path) removeFolder.mutate({ library: name, path }, { onSuccess: () => notice(t('web_admin_library_folder_removed')) })
        }}
      />
      <WebDialog open={adding} onClose={() => setAdding(false)} title={t('web_admin_library_add_folder_to', { p1: name })} label={t('web_admin_library_add_folder')} size="wide">
        {adding && (
          <div className={form.form} data-admin-add-folder>
            <FolderBrowser
              fetchDirectory={fetchers.fetchDirectory}
              fetchDrives={fetchers.fetchDrives}
              initialPath={locations[0] ? (locations[0].replace(/[\\/][^\\/]*$/, '') || '/') : ''}
              networkPath={supportsNetwork}
              actionLabel={t('web_admin_libraries_add_folder')}
              onCancel={() => setAdding(false)}
              onPick={(path, networkPath) => {
                setAdding(false)
                addFolder.mutate({ library: name, path, networkPath }, { onSuccess: () => notice(t('web_admin_library_folder_added')) })
              }}
            />
          </div>
        )}
      </WebDialog>
    </Panel>
  )
}
