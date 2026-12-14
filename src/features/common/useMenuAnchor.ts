// The half every item-menu hook shares: which item the menu is open for and where, how a menu is opened, and the card wiring (right-click, Menu key, the touch "more" button).
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useCallback, useState, type MouseEvent } from 'react'
import { contextMenuPoint, menuFrom, type CardActions, type MenuAt } from '../../ui'
import { useTranslate } from './useTranslate'

export type MenuAnchor<O> = { item: BaseItemDto; point: MenuAt | null; options: O }

/** `base` holds the options a menu needs even when nobody passes any; `defaults` apply to every open, per-open options override them. */
export function useMenuAnchor<O extends object>(defaults: Partial<O>, base: O) {
  const { t } = useTranslate()
  const [state, setState] = useState<MenuAnchor<O> | null>(null)
  const defaultsKey = JSON.stringify(defaults)

  const open = useCallback(
    (item: BaseItemDto, point: MenuAt | null, options?: Partial<O>) =>
      setState({ item, point, options: { ...base, ...(JSON.parse(defaultsKey) as Partial<O>), ...options } }),
    [defaultsKey, base],
  )

  const cardActions = useCallback(
    (item: BaseItemDto, options?: Partial<O>): Pick<CardActions, 'onContextMenu' | 'onMore' | 'moreLabel'> => ({
      // on a PC a right-click opens at the pointer and the Menu key drops from the card; after a finger, centered
      onContextMenu: (e: MouseEvent<HTMLElement>) => {
        e.preventDefault()
        open(item, contextMenuPoint(e) ?? menuFrom(e.currentTarget), options)
      },
      onMore: (button: HTMLElement) => open(item, menuFrom(button), options),
      moreLabel: t('more'),
    }),
    [open, t],
  )

  return { state, setState, open, cardActions }
}
