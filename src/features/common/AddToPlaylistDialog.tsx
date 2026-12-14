import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { qk } from '../../api/queryKeys'
import { useApi, useUserId } from '../../api/session'
import { moveFocus } from '../../app/spatialNav'
import { toast } from '../../app/toast'
import { CircularProgress } from '../../ui'
import { Field } from '../../ui/web/Field'
import { MenuList, type MenuItem } from '../../ui/web/Menu'
import { SearchField } from '../../ui/web/SearchField'
import { WebButton } from '../../ui/web/WebButton'
import { WebDialog } from '../../ui/web/WebDialog'
import { useTranslate } from './useTranslate'
import styles from './AddToPlaylistDialog.module.css'
import { fieldArrowExit } from '../../ui/lib/fieldArrowExit'
import { addToPlaylist, createPlaylist, editablePlaylists } from './playlists'
import { errorMessage } from '../../lib/errors'
import { TextInput } from '../../ui/web/TextInput'

const MEDIA_TYPE_KEY: Record<string, string> = { Video: 'video', Audio: 'audio', Photo: 'photos' }

const errorText = (t: (k: string) => string, err: unknown) => `${t('error')}: ${errorMessage(err)}`

/**
 * Upstream `PlaylistDialog` + `PlaylistList` (W/ui/detail/PlaylistList.kt): search box (750 ms debounce, the
 * search button fires at once), the editable playlists with media type and item count, and "Create new
 * playlist". Picking one adds the item and shows "Success".
 */
export function AddToPlaylistDialog({ item, onClose }: { item: BaseItemDto; onClose: () => void }) {
  const { t } = useTranslate()
  const api = useApi()
  const qc = useQueryClient()
  const userId = useUserId()
  const [input, setInput] = useState('')
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const columnRef = useRef<HTMLDivElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const searchFocused = useRef(false)

  useEffect(() => {
    if (input === query) return
    const h = window.setTimeout(() => setQuery(input), 750)
    return () => window.clearTimeout(h)
  }, [input, query])

  const playlists = useQuery({
    queryKey: qk('detail', 'editablePlaylists', query),
    queryFn: ({ signal }) => editablePlaylists(api, userId, query, t('unknown'), signal),
    staleTime: 0,
  })

  // Focus moves to the list once it loads, unless the user is in the search box.
  useEffect(() => {
    if (playlists.isSuccess && !searchFocused.current) {
      listRef.current?.querySelector<HTMLElement>('[data-focusable]')?.focus({ preventScroll: true })
    }
  }, [playlists.isSuccess, playlists.data])

  const itemId = item.Id ?? ''
  const pick = async (playlistId: string) => {
    onClose()
    try {
      await addToPlaylist(api, playlistId, itemId, userId)
      toast(t('success'))
      void qc.invalidateQueries({ queryKey: qk('detail', 'playlist', playlistId) })
    } catch (err) {
      toast(errorText(t, err))
    }
  }

  const create = async (name: string) => {
    setCreating(false)
    onClose()
    try {
      const id = await createPlaylist(api, name, [itemId], userId)
      if (id) toast(t('success'))
      else toast(t('web_error_creating_playlist'), { long: true })
    } catch (err) {
      toast(errorText(t, err))
    }
  }

  return (
    <>
      {/* PlaylistList.kt:290-305: focus starts on an invisible placeholder, not in the search box (no on-screen
          keyboard over the list on a phone); the first playlist takes it once the list loads. */}
      <WebDialog open onClose={onClose} title={t('add_to_playlist')} className={styles.panel} initialFocus={() => columnRef.current}>
        <div ref={columnRef} className={styles.column} tabIndex={-1}>
          {/* spatialNav leaves arrow keys to text inputs; PlaylistList.kt's D-pad still moves out of the field. */}
          <div
            className={styles.searchRow}
            onFocus={() => (searchFocused.current = true)}
            onBlur={() => (searchFocused.current = false)}
            onKeyDown={(e) => {
              const el = e.target
              if (!(el instanceof HTMLInputElement)) return
              const rtl = getComputedStyle(el).direction === 'rtl'
              const dir = fieldArrowExit(e.key, el, rtl, e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
              // Down goes to the first playlist (the arrows' own pick by position may land on another row)
              const first = dir === 'down' ? listRef.current?.querySelector<HTMLElement>('[role^="menuitem"]') : null
              if (first) {
                e.preventDefault()
                first.focus()
              } else if (dir && moveFocus(dir)) e.preventDefault()
            }}
          >
            <SearchField
              value={input}
              onChange={setInput}
              onSubmit={(q) => {
                if (q.trim() !== '') setQuery(q)
              }}
              label={t('search')}
              width={512}
              className={styles.search}
              inputRef={searchRef}
            />
          </div>
          {playlists.isPending ? (
            <div className={styles.spinner}>
              <CircularProgress size={48} />
            </div>
          ) : playlists.isError ? (
            <p className={styles.error}>{errorText(t, playlists.error)}</p>
          ) : (
            <MenuList
              ref={listRef}
              label={t('add_to_playlist')}
              close={onClose}
              // Up from the first row goes back to the search box (PlaylistList.kt's D-pad), instead of wrapping
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' || e.target !== listRef.current?.querySelector('[role^="menuitem"]')) return
                e.preventDefault()
                searchRef.current?.focus()
              }}
              items={[
                ...playlists.data.map(
                  (p): MenuItem => ({
                    id: p.id,
                    label: p.name,
                    detail: t(MEDIA_TYPE_KEY[p.mediaType ?? ''] ?? 'unknown'),
                    end: t('items', { count: p.count }),
                    // it closes the dialog itself, then adds
                    keepOpen: true,
                    run: () => void pick(p.id),
                  }),
                ),
                // the name prompt opens over this dialog
                { id: 'create', label: t('create_playlist'), icon: 'plus', lineBefore: playlists.data.length > 0, keepOpen: true, run: () => setCreating(true) },
              ]}
            />
          )}
        </div>
      </WebDialog>
      {creating && <CreatePlaylistDialog onCancel={() => setCreating(false)} onSubmit={(name) => void create(name)} />}
    </>
  )
}

/** The name prompt of "Create new playlist". Upstream's keyboard Done submits a blank name; here it does not. */
function CreatePlaylistDialog({ onCancel, onSubmit }: { onCancel: () => void; onSubmit: (name: string) => void }) {
  const { t } = useTranslate()
  const [name, setName] = useState('')
  const valid = name.trim() !== ''
  const submit = () => {
    if (valid) onSubmit(name)
  }
  return (
    <WebDialog
      open
      onClose={onCancel}
      title={t('create_playlist')}
      buttons={
        <>
          <WebButton kind="text" onClick={onCancel}>
            {t('cancel')}
          </WebButton>
          <WebButton kind="primary" disabled={!valid} onClick={submit}>
            {t('submit')}
          </WebButton>
        </>
      }
    >
      <Field label={t('name')}>
        <TextInput value={name} onChange={setName} onSubmit={submit} label={t('name')} autoFocus autoCapitalize="words" enterKeyHint="done" width="full" />
      </Field>
    </WebDialog>
  )
}
