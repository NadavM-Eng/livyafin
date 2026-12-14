import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { useSession } from '../../api/session'
import { usePrefs } from '../../stores/preferences'
import { ContextMenu, DialogPopup, type CardActions, type MenuAt } from '../../ui'
// Media information / add to playlist / choose stream dialogs opened from the menu.
import { ItemDialogsHost } from './ItemDialogsHost'
import { buildItemMenu, buildPlayWithMenu, type ItemMenuOptions } from './itemMenu'
import { getItemMenuHandlers } from './itemMenuHandlers'
import { itemTitle } from './itemText'
import { isEditableType } from './itemKinds'
import { canDeleteItem, useItemActions } from './useItemActions'
import { DeleteConfirm } from './DeleteConfirm'
import { RefreshDialog } from './RefreshDialog'
import { isShokoTitle } from './shoko'
import { useMenuAnchor } from './useMenuAnchor'
import { useTranslate } from './useTranslate'

const NO_OPTIONS: ItemMenuOptions = {}

export type ItemContextMenu = {
  /** Opens the menu for `item`; `point` = pointer position for a mouse right-click, null = centered dialog. */
  open: (item: BaseItemDto, point: MenuAt | null, options?: ItemMenuOptions) => void
  /**
   * Card wiring: right-click / long-press / keyboard Menu key (`onContextMenu`) and the touch "more"
   * button (`onMore`). Spread into any UI kit card: `<BannerCard {...props} {...menu.cardActions(item)} />`.
   */
  cardActions: (item: BaseItemDto, options?: ItemMenuOptions) => Pick<CardActions, 'onContextMenu' | 'onMore' | 'moreLabel'>
  /** Render once in the page. */
  element: ReactNode
}

/**
 * The item long-press menu (upstream `ContextMenuDialog` for `ContextMenu.ForBaseItem`) with its delete
 * confirmation and "Play with" sub-menu. `defaults` apply to every open; per-open options override them.
 */
export function useItemContextMenu(defaults: ItemMenuOptions = {}): ItemContextMenu {
  const { t } = useTranslate()
  const navigate = useNavigate()
  const actions = useItemActions()
  const session = useSession()
  const manageMedia = usePrefs('manageMedia')
  const { state, setState, open, cardActions } = useMenuAnchor<ItemMenuOptions>(defaults, NO_OPTIONS)
  const [toDelete, setToDelete] = useState<{ item: BaseItemDto; onDelete?: (item: BaseItemDto) => void } | null>(null)
  const [playWith, setPlayWith] = useState<BaseItemDto | null>(null)
  const [refreshing, setRefreshing] = useState<BaseItemDto | null>(null)

  const tr = t
  const items = useMemo(() => {
    if (!state) return []
    return buildItemMenu(state.item, state.options, {
      t: tr,
      navigate: (p) => void navigate(p),
      canDelete: canDeleteItem(state.item, manageMedia, session?.userDto),
      canEdit: session?.userDto?.Policy?.IsAdministrator === true && isEditableType(state.item.Type),
      setPlayed: (i, v) => void actions.setPlayed(i, v),
      setFavorite: (i, v) => void actions.setFavorite(i, v),
      removeFromNextUp: (i) => void actions.removeFromNextUp(i),
      requestDelete: (item) => setToDelete({ item, onDelete: state.options.onDelete }),
      openPlayWith: setPlayWith,
      requestRefresh: (item) => {
        setState(null)
        setRefreshing(item)
      },
      handlers: getItemMenuHandlers(),
      closeMenu: () => setState(null),
    })
  }, [state, tr, navigate, manageMedia, session?.userDto, actions])

  const element = (
    <>
      <ItemDialogsHost />
      {state && (
        <ContextMenu open title={itemTitle(state.item) ?? ''} items={items} point={state.point} onClose={() => setState(null)} />
      )}
      {toDelete && (
        <DeleteConfirm
          body={itemTitle(toDelete.item)}
          onCancel={() => setToDelete(null)}
          onConfirm={() => {
            const { item, onDelete } = toDelete
            setToDelete(null)
            // Close the menu too: the item is gone (and a detail page's onDelete navigates Back).
            setState(null)
            if (onDelete) onDelete(item)
            else void actions.deleteItem(item)
          }}
        />
      )}
      {refreshing && <RefreshDialog target={{ id: refreshing.Id ?? '', name: itemTitle(refreshing) ?? '', shoko: isShokoTitle(refreshing) }} onClose={() => setRefreshing(null)} />}
      {playWith && (
        <DialogPopup
          open
          title={t('play_with')}
          elevation={3}
          items={buildPlayWithMenu(playWith, { t: tr, navigate: (p) => void navigate(p) })}
          onClose={() => setPlayWith(null)}
        />
      )}
    </>
  )

  return { open, cardActions, element }
}
