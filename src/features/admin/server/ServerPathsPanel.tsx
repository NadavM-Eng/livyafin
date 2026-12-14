// The Server page's "Paths and storage" panel (board P-Server): the cache and metadata folders (typed or chosen in the folder browser) and each disk with its free space and what it holds.
import type { ServerConfiguration } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStorage } from '../api/queries'
import { useFolderFetchers } from '../api/server'
import type { DraftPart } from '../api/useDraft'
import { WebDialog } from '../../../ui/web/WebDialog'
import form from '../../../ui/web/DialogForm.module.css'
import { adminBytes } from '../ui/bytes'
import { FolderBrowser } from '../ui/FolderBrowser'
import { FormRow, RowAction } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { ProgressBar2 } from '../ui/ProgressBar2'
import { TextInput } from '../../../ui/web/TextInput'
import styles from './Server.module.css'
import { serverDisks } from './serverModel'
import { BlockEmpty } from '../ui/BlockStates'
import { blockState } from '../ui/blockState'

type PathKey = 'CachePath' | 'MetadataPath'

export function ServerPathsPanel({ config }: { config: DraftPart<ServerConfiguration> }) {
  const { t, i18n } = useTranslation()
  const storage = useStorage()
  const folders = useFolderFetchers()
  const [browsing, setBrowsing] = useState<PathKey | null>(null)
  const c = config.value
  const bytes = (n: number) => adminBytes(n, i18n.language)
  const disks = serverDisks(storage.data)
  const labelKey = (k: PathKey) => (k === 'CachePath' ? 'web_admin_server_cache_path' : 'web_admin_server_metadata_path')
  const pathRow = (k: PathKey, which: 'cache' | 'metadata') => (
    <FormRow label={t(labelKey(k))} changed={config.changed(k)} field={k}>
      <TextInput value={c[k] ?? ''} onChange={(x) => config.set(k, x)} label={t(labelKey(k))} width={220} mono placeholder={t('web_admin_server_path_default')} />
      <RowAction onClick={() => setBrowsing(k)} name={`browse-${which}`}>
        {t('web_admin_server_browse')}
      </RowAction>
    </FormRow>
  )
  return (
    <Panel name="paths" title={t('web_admin_server_paths')}>
      <div>
        {pathRow('CachePath', 'cache')}
        {pathRow('MetadataPath', 'metadata')}
        <FormRow label={t('web_admin_server_disks')} />
        {blockState(storage) ?? (disks.length === 0 ? (
          <BlockEmpty text={t('web_admin_server_no_disks')} />
        ) : (
          <ul className={styles.disks}>
            {disks.map((d, i) => (
              <li key={d.key} className={styles.disk} data-admin-disk data-admin-row>
                <span className={styles.diskHead}>
                  <span>
                    <span className={styles.diskName}>{t('web_admin_server_disk', { p1: i + 1 })}</span>
                    <span className={styles.muted}> · {t('web_admin_server_disk_of', { p1: bytes(d.totalBytes - d.usedBytes), p2: bytes(d.totalBytes) })}</span>
                  </span>
                  <span className={d.percent >= 90 ? styles.full : undefined}>{Math.round(d.percent)}%</span>
                </span>
                <ProgressBar2 value={d.percent} tone={d.percent >= 90 ? 'error' : 'accent'} label={t('web_admin_server_disk_label', { p1: i + 1 })} />
                <ul className={styles.diskItems} aria-label={t('web_admin_server_disk_holds')}>
                  {d.roles.map((r) => (
                    <li key={r} className={styles.diskItem}>
                      {t(`web_admin_server_role_${r}`)}
                    </li>
                  ))}
                  {d.libraries.map((name) => (
                    <li key={`lib-${name}`} className={`${styles.diskItem} ${styles.diskLibrary}`} dir="auto">
                      {name}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        ))}
      </div>
      <WebDialog open={browsing != null} onClose={() => setBrowsing(null)} title={browsing != null ? t(labelKey(browsing)) : undefined} label={t('web_admin_server_choose_folder')} size="wide">
        {browsing != null && (
          <div className={form.form}>
            <FolderBrowser
              fetchDirectory={folders.fetchDirectory}
              fetchDrives={folders.fetchDrives}
              initialPath={c[browsing] ?? ''}
              actionLabel={t('web_admin_server_choose_this_folder')}
              help={t('web_admin_server_path_help')}
              onCancel={() => setBrowsing(null)}
              onPick={(path) => {
                config.set(browsing, path)
                setBrowsing(null)
              }}
            />
          </div>
        )}
      </WebDialog>
    </Panel>
  )
}
