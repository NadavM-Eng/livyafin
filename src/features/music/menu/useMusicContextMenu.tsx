import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '../../../api/session'
import { usePrefs } from '../../../stores/preferences'
import { ContextMenu, type CardActions, type MenuAt } from '../../../ui'
import { ItemDialogsHost } from '../../common/ItemDialogsHost'
import { getItemMenuHandlers } from '../../common/itemMenuHandlers'
import { itemTitle } from '../../common/itemText'
import { canDeleteItem, useItemActions } from '../../common/useItemActions'
import { DeleteConfirm } from '../../common/DeleteConfirm'
import { useMenuAnchor } from '../../common/useMenuAnchor'
import { useTranslate } from '../../common/useTranslate'
import { buildMusicMenu, type MusicMenuActions, type MusicMenuOptions } from './musicMenu'

// Loaded on use: audio playlists sit in the item page, which every movie opens (MusicHost loads it the same way).
const musicService = () => import('../service/musicService')

type OpenOptions = Omit<MusicMenuOptions, 'canDelete'>
const BASE_OPTIONS: OpenOptions = { index: 0 }

export type MusicPageMenuConfig = {
  /** The page's own item: deleting it goes back, deleting anything else refreshes the page (MU-6). */
  pageItemId?: string | null
  /** Page-specific Play (album songs: the album from that song). Default: play the pressed item. */
  onPlay?: (index: number, item: BaseItemDto) => void
  onRemoveFromPlaylist?: (index: number, item: BaseItemDto) => void
  defaults?: Partial<OpenOptions>
}

export type MusicContextMenu = {
  /** `at`: the pointer for a right-click, a box to drop from for a button, null for the centered window. */
  open: (item: BaseItemDto, at: MenuAt | null, options?: Partial<OpenOptions>) => void
  /** Right-click / Menu key / long-press and the touch "more" button of a card or row. */
  cardActions: (item: BaseItemDto, options?: Partial<OpenOptions>) => Pick<CardActions, 'onContextMenu' | 'onMore' | 'moreLabel'>
  element: ReactNode
}

/**
 * The music long-press menu (`ContextMenu.ForMusic` + `ContextMenuDialog`) for album, artist, song and playlist
 * pages, built on the shared menu UI and item actions. The Delete entry keeps the menu open and asks first.
 */
export function useMusicContextMenu(config: MusicPageMenuConfig = {}): MusicContextMenu {
  const { t } = useTranslate()
  const navigate = useNavigate()
  const actions = useItemActions()
  const session = useSession()
  const manageMedia = usePrefs('manageMedia')
  const { state, setState, open, cardActions } = useMenuAnchor<OpenOptions>(config.defaults ?? {}, BASE_OPTIONS)
  const [toDelete, setToDelete] = useState<BaseItemDto | null>(null)
  const { pageItemId, onPlay, onRemoveFromPlaylist } = config

  const items = useMemo(() => {
    if (!state) return []
    const a: MusicMenuActions = {
      navigate: (p) => void navigate(p),
      // MU-5: upstream's album page plays the album at the pressed index even for a "More like this" card
      play: onPlay ?? ((_i, item) => void musicService().then((m) => m.playItem(item))),
      playNext: (_i, item) => void musicService().then((m) => m.playNext(item)),
      addToQueue: (item) => void musicService().then((m) => m.addToQueue(item)),
      removeFromPlaylist: (i, item) => onRemoveFromPlaylist?.(i, item),
      addToPlaylist: (item) => getItemMenuHandlers().addToPlaylist(item),
      requestDelete: setToDelete,
      setFavorite: (item, v) => void actions.setFavorite(item, v),
    }
    return buildMusicMenu(
      state.item,
      { ...state.options, showRemoveFromPlaylist: state.options.showRemoveFromPlaylist && !!onRemoveFromPlaylist, canDelete: canDeleteItem(state.item, manageMedia, session?.userDto) },
      t,
      a,
    )
  }, [state, navigate, onPlay, onRemoveFromPlaylist, actions, manageMedia, session?.userDto, t])

  const element = (
    <>
      {/* Add to playlist opens the shared item dialog: the album and song pages have no title menu to draw it */}
      <ItemDialogsHost />
      {state && <ContextMenu open title={itemTitle(state.item) ?? ''} items={items} point={state.point} onClose={() => setState(null)} />}
      {toDelete && (
        <DeleteConfirm
          body={itemTitle(toDelete)}
          onCancel={() => setToDelete(null)}
          onConfirm={() => {
            const item = toDelete
            setToDelete(null)
            setState(null)
            void actions.deleteItem(item).then(() => {
              if (pageItemId && item.Id === pageItemId) void navigate(-1)
            })
          }}
        />
      )}
    </>
  )

  return { open, cardActions, element }
}
