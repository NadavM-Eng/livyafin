// A server-folder browser in design D's look (board P-AddLibrary): the folder being looked at with "Up one level", its subfolders to click into, then the path, an optional network path and "Add folder"; in file mode it chooses a file.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { fileChoices, folderChoices, parentOf, type FileEntry, type FolderEntry } from './folderPath'
import styles from './FolderBrowser.module.css'
import { TextInput } from '../../../ui/web/TextInput'

export type FolderBrowserProps = {
  fetchDirectory: (path: string) => Promise<FolderEntry[]>
  fetchDrives: () => Promise<FolderEntry[]>
  initialPath?: string
  /**
   * File mode (Live TV's playlist, guide and post-recording program): files are listed too, browsing starts in the
   * file's folder, a click opens a folder or selects a file, a double-click picks a file.
   */
  files?: boolean
  /** Show the network share path field (10.11 servers). */
  networkPath?: boolean
  /** The button's text ("Add folder", "Choose"). */
  actionLabel: string
  onPick: (path: string, networkPath?: string) => void
  /** A quiet Cancel before the main action (the browser is the whole dialog). */
  onCancel?: () => void
  /** A line under the path field ("Empty uses the server default…"). */
  help?: string
}

type Listing = { path: string; choices: FileEntry[]; failed: boolean } | 'loading'

export function FolderBrowser({ fetchDirectory, fetchDrives, initialPath = '', files = false, networkPath = false, actionLabel, onPick, onCancel, help }: FolderBrowserProps) {
  const { t } = useTranslation()
  // a file's own folder is where browsing starts
  const [browsing, setBrowsing] = useState(files && initialPath ? (parentOf(initialPath) ?? '') : initialPath)
  const [path, setPath] = useState(initialPath)
  const [network, setNetwork] = useState('')
  const [listing, setListing] = useState<Listing>('loading')

  useEffect(() => {
    let live = true
    const load = browsing === '' ? fetchDrives() : fetchDirectory(browsing)
    load.then(
      (entries) => live && setListing({ path: browsing, choices: files ? fileChoices(entries) : folderChoices(entries).map((c) => ({ ...c, folder: true })), failed: false }),
      () => live && setListing({ path: browsing, choices: [], failed: true }),
    )
    return () => {
      live = false
    }
  }, [browsing, fetchDirectory, fetchDrives, files])

  const open = (p: string) => {
    setListing('loading')
    setBrowsing(p)
    // a folder browser answers with the folder it opened; in file mode the path stays the file
    if (!files) setPath(p)
  }
  const parent = browsing === '' ? null : (parentOf(browsing) ?? '')

  return (
    <div className={styles.browser} data-admin-folder-browser>
      {/* the path on top: typing works too (S-Server-Libraries) */}
      <TextInput value={path} onChange={setPath} label={t(files ? 'web_admin_livetv_file_path' : 'web_admin_libraries_folder_path')} width="full" mono autoFocus />
      <div className={styles.listBox}>
      <div className={styles.head}>
        <span className={styles.current} dir="ltr">
          {browsing || '/'}
        </span>
        {parent !== null && (
          <button type="button" className={styles.up} onClick={() => open(parent)} data-focusable>
            <svg className={styles.upIcon} viewBox="0 0 24 24" aria-hidden="true">
              <path d="M6 15l6-6 6 6" />
            </svg>
            {t('web_admin_libraries_up')}
          </button>
        )}
      </div>
      <ul className={styles.list} role="listbox" aria-label={browsing || '/'}>
        {listing === 'loading' ? (
          <li className={styles.note}>…</li>
        ) : listing.failed ? (
          <li className={styles.note}>{t('web_admin_libraries_cannot_open')}</li>
        ) : listing.choices.length === 0 ? (
          <li className={styles.note}>{t(files ? 'web_admin_livetv_empty_folder' : 'web_admin_libraries_empty_folder')}</li>
        ) : (
          listing.choices.map((c) => (
            <li key={c.path} role="option" aria-selected={path === c.path}>
              <button
                type="button"
                className={styles.folder}
                data-selected={path === c.path || undefined}
                onClick={() => (files && c.folder ? open(c.path) : setPath(c.path))}
                onDoubleClick={() => (files ? !c.folder && onPick(c.path) : open(c.path))}
                onKeyDown={files ? undefined : (e) => e.key === 'ArrowRight' && open(c.path)}
                data-focusable
              >
                <EntryIcon folder={c.folder} />
                <span dir="ltr" data-tip={c.path} data-tip-when="overflow">
                  {c.path.split(/[\\/]/).filter(Boolean).pop() ?? c.path}
                </span>
              </button>
              {!files && (
                <button type="button" className={styles.into} aria-label={c.path} onClick={() => open(c.path)} data-focusable>
                  ›
                </button>
              )}
            </li>
          ))
        )}
      </ul>
      </div>
      {help && <p className={styles.help}>{help}</p>}
      {networkPath && (
        <label className={styles.network}>
          <span className={styles.networkLabel}>{t('web_admin_libraries_network_path')}</span>
          <TextInput value={network} onChange={setNetwork} label={t('web_admin_libraries_network_path')} width="full" mono />
          <span className={styles.help}>{t('web_admin_libraries_network_help')}</span>
        </label>
      )}
      <div className={styles.foot} data-web-dialog-buttons>
        {onCancel && (
          <WebButton kind="text" onClick={onCancel}>
            {t('web_admin_kit_cancel')}
          </WebButton>
        )}
        <WebButton kind="primary" disabled={path.trim() === ''} onClick={() => onPick(path.trim(), network.trim() || undefined)} data-admin-pick-folder>
          {actionLabel}
        </WebButton>
      </div>
    </div>
  )
}

function EntryIcon({ folder }: { folder: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      {folder ? <path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" /> : <path d="M6 3h8l4 4v14H6zM14 3v4h4" />}
    </svg>
  )
}
