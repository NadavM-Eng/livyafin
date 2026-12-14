// One library's admin page (design D, board P-Library): its folders, then General, Metadata and Actions beside Subtitles, Images and Extraction, one draft of the library's options with the Save/Discard bar, and Remove this library at the end.
import type { LibraryOptions } from '@jellyfin/sdk/lib/generated-client/models'
import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { nav } from '../../../app/nav'
import { useApi } from '../../../api/session'
import { normaliseId } from '../api/ids'
import { updateConfig } from '../api/configQueue'
import { libraryKeys, libraryOptionsResource, updateNetworkPath, useAvailableOptions, useLibraryCounts, useScanLibrary, useRemoveLibrary, useRenameLibrary, useVirtualFolders, waitForLibraryId, type PathInfo } from '../api/libraries'
import { useSystemInfo } from '../api/queries'
import { draftPart, useDraft } from '../api/useDraft'
import { useDraftSave } from '../api/useDraftSave'
import { isForbiddenError } from '../shell/gate'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { AdminForbidden } from '../ui/AdminForbidden'
import { BlockError, BlockLoading } from '../ui/BlockStates'
import { DangerStrip } from '../ui/DangerStrip'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { DashPage, PageBar } from '../ui/PageBar'
import { PanelColumns, PanelNote } from '../ui/Panel'
import { SaveBar } from '../ui/SaveBar'
import { shortNumber } from '../ui/shortNumber'
import { typeKey } from './librariesModel'
import { LibraryActionsPanel } from './LibraryActionsPanel'
import { LibraryExtractionPanel } from './LibraryExtractionPanel'
import { LibraryFoldersPanel } from './LibraryFoldersPanel'
import { LibraryGeneralPanel } from './LibraryGeneralPanel'
import { LibraryImagesPanel } from './LibraryImagesPanel'
import { LibraryMetadataPanel } from './LibraryMetadataPanel'
import { libraryChangeNames, firstTypeWith } from './libraryOptions'
import { LibrarySubtitlesPanel } from './LibrarySubtitlesPanel'
import { RenameLibraryDialog } from './RenameLibraryDialog'
import { nameTaken } from '../../../lib/names'

interface LibraryDraft {
  options: LibraryOptions
  /** Network share path per folder (10.11 only). */
  network: Record<string, string>
}

export default function LibraryPage() {
  const { t, i18n } = useTranslation()
  const params = useParams()
  const itemId = normaliseId(params.itemId) ?? ''
  const api = useApi()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const folders = useVirtualFolders()
  const info = useSystemInfo()
  const folder = folders.data?.find((f) => normaliseId(f.ItemId) === itemId)
  const type = folder?.CollectionType ?? null
  const available = useAvailableOptions(type)
  const counts = useLibraryCounts(folder ? [folder] : undefined)
  const rename = useRenameLibrary()
  const removeLibrary = useRemoveLibrary()
  const scan = useScanLibrary()
  const [newName, setNewName] = useState<string | null>(null)
  const [dialog, setDialog] = useState<null | 'scan' | 'remove' | 'rename'>(null)
  const [renaming, setRenaming] = useState(false)

  const serverValue = useMemo((): LibraryDraft | undefined => {
    if (!folder?.LibraryOptions) return undefined
    const network: Record<string, string> = {}
    for (const p of (folder.LibraryOptions.PathInfos ?? []) as PathInfo[]) if (p.Path) network[p.Path] = p.NetworkPath ?? ''
    return { options: folder.LibraryOptions, network }
  }, [folder])
  const draft = useDraft<LibraryDraft>(serverValue)
  const { saving, error: saveError, save: saveDraft } = useDraftSave(draft)

  if (folders.isError && !folders.data) {
    return (
      <DashPage name="library">
        <PageBar title={t('web_admin_libraries_title')} parent={{ label: t('web_admin_libraries_title'), to: nav.admin.libraries() }} />
        {isForbiddenError(folders.error) ? <AdminForbidden /> : <BlockError onRetry={() => void folders.refetch()} />}
      </DashPage>
    )
  }
  if (renaming) {
    return (
      <DashPage name="library">
        <PageBar title={newName ?? '…'} parent={{ label: t('web_admin_libraries_title'), to: nav.admin.libraries() }} />
        <BlockLoading />
      </DashPage>
    )
  }
  if (!folders.data || !serverValue || !folder) {
    return (
      <DashPage name="library">
        <PageBar title={folders.data ? t('web_admin_libraries_title') : '…'} parent={{ label: t('web_admin_libraries_title'), to: nav.admin.libraries() }} />
        {folders.data ? <PanelNote>{t('web_admin_library_not_found')}</PanelNote> : <BlockLoading />}
      </DashPage>
    )
  }

  const name = folder.Name ?? ''
  const id = folder.ItemId ?? itemId
  const options = draftPart(draft, 'options')
  const network = draftPart(draft, 'network')
  const lang = i18n.language
  const changedKeys = new Set(draft.changes.map((c) => String(c.path[0] === 'options' ? c.path[1] : 'network')))
  const isMusic = type === 'music'
  const isBooks = type === 'books'
  const c = counts.data?.get(itemId)
  const locations = folder.Locations ?? []
  const pathInfos = (options.value.PathInfos ?? []) as PathInfo[]
  // network share paths exist up to Jellyfin 10.x (12 dropped them); 10.11 leaves empty ones out of its answers
  const supportsNetwork = Number((info.data?.Version ?? '10').split('.')[0]) < 12 || pathInfos.some((p) => 'NetworkPath' in p)
  const sub = [t(typeKey(type)), t('web_admin_libraries_tile_folders', { count: locations.length, p1: locations.length }), c ? t(`web_admin_libraries_kind_${c.mainKind}`, { count: c.main, p1: shortNumber(c.main, lang) }) : null, c?.episodes != null ? t('web_admin_libraries_kind_episodes', { count: c.episodes, p1: shortNumber(c.episodes, lang) }) : null]
    .filter(Boolean)
    .join(' · ')
  const typeList = (available.data?.TypeOptions ?? []).filter((x) => x.Type)
  const imageType = firstTypeWith(typeList, 'Image')

  const save = () =>
    saveDraft(async () => {
      const optionChanges = draft.changes.filter((ch) => ch.path[0] === 'options').map((ch) => ({ path: ch.path.slice(1), value: ch.value }))
      if (optionChanges.length) await updateConfig<LibraryOptions>(libraryOptionsResource(api, id), optionChanges)
      for (const ch of draft.changes.filter((x) => x.path[0] === 'network')) {
        const path = String(ch.path[1])
        await updateNetworkPath(api, name, path, String(ch.value ?? ''))
      }
      await qc.invalidateQueries({ queryKey: libraryKeys.folders() })
    }, t('web_admin_library_saved'))

  const nameValue = newName ?? name
  // its own name is not taken; a change of case only stays blocked, as the list holds the library itself
  const taken = nameValue.trim() !== name && nameTaken(nameValue, (folders.data ?? []).map((f) => f.Name))
  const doRename = () => {
    // the old id goes away at once: the page waits instead of saying "not found"
    setRenaming(true)
    const target = nameValue.trim()
    rename.mutate(
      { name, newName: target },
      {
        onError: () => setRenaming(false),
        onSuccess: async () => {
          const newId = await waitForLibraryId(api, target)
          await qc.invalidateQueries({ queryKey: libraryKeys.folders() })
          setRenaming(false)
          setDialog(null)
          setNewName(null)
          notice(t('web_admin_library_renamed'))
          navigate(newId ? nav.admin.library(newId) : nav.admin.libraries(), { replace: true })
        },
      },
    )
  }

  return (
    <DashPage name="library">
      <PageBar
        title={name}
        parent={{ label: t('web_admin_libraries_title'), to: nav.admin.libraries() }}
        sub={sub}
        end={
          <>
            <WebButton kind="text" to={nav.itemEdit(id)} data-admin-action="edit-library">
              <LineIcon name="edit" />
              {t('web_admin_library_edit')}
            </WebButton>
            <WebButton kind="text" onClick={() => setDialog('scan')} disabled={scan.isPending} data-admin-action="scan-library">
              <LineIcon name="refresh" />
              {t('web_admin_library_scan')}
            </WebButton>
          </>
        }
      />

      <LibraryFoldersPanel name={name} locations={locations} network={network} supportsNetwork={supportsNetwork} />

      <PanelColumns
        start={
          <>
            <LibraryGeneralPanel
              draft={draft}
              type={type}
              name={name}
              onRename={() => {
                setNewName(name)
                setDialog('rename')
              }}
              renameDisabled={rename.isPending || renaming}
            />
            <LibraryMetadataPanel draft={draft} available={available.data} typeList={typeList} isMusic={isMusic} />
            <LibraryActionsPanel itemId={id} name={name} titles={c ? c.main + (c.episodes ?? 0) : undefined} />
          </>
        }
        end={
          <>
            {!isMusic && !isBooks && <LibrarySubtitlesPanel draft={draft} available={available.data} />}
            {imageType && <LibraryImagesPanel options={options} typeList={typeList} firstType={imageType} />}
            {!isBooks && <LibraryExtractionPanel draft={draft} available={available.data} isMusic={isMusic} />}
          </>
        }
      />

      <DangerStrip name="remove-library" title={t('web_admin_library_remove_title')} body={t('web_admin_library_remove_body')} action={t('web_admin_library_remove_action')} onAction={() => setDialog('remove')} />

      <SaveBar busy={saving} error={saveError} dirty={draft.dirty} changeCount={changedKeys.size} names={libraryChangeNames(changedKeys, t)} onSave={() => void save()} onDiscard={draft.reset} blocker={draft.blocker} />

      <Confirm
        open={dialog === 'scan'}
        title={t('web_admin_library_scan_title', { p1: name })}
        body={t('web_admin_library_scan_body')}
        confirmLabel={t('web_admin_libraries_scan')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          scan.mutate(id, { onSuccess: () => notice(t('web_admin_library_scan_started'), { kind: 'info' }) })
        }}
      />
      <RenameLibraryDialog
        open={dialog === 'rename'}
        name={name}
        value={nameValue}
        onChange={setNewName}
        taken={taken}
        busy={renaming}
        onClose={() => {
          setDialog(null)
          if (!renaming) setNewName(null)
        }}
        onCancel={() => {
          setDialog(null)
          setNewName(null)
        }}
        onRename={doRename}
      />
      <Confirm
        open={dialog === 'remove'}
        tone="danger"
        title={t('web_admin_library_remove_confirm_title', { p1: name })}
        body={t('web_admin_library_remove_confirm_body')}
        confirmLabel={t('web_admin_library_remove_action')}
        typedConfirm={{ phrase: name, label: t('web_admin_library_remove_type', { p1: name }) }}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          removeLibrary.mutate(name, {
            onSuccess: () => {
              draft.reset()
              notice(t('web_admin_library_removed', { p1: name }))
              navigate(nav.admin.libraries(), { replace: true })
            },
          })
        }}
      />
    </DashPage>
  )
}
