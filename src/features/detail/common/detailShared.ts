// Small pieces that several detail pages repeated: trailers, display toggles, the logo of the header and the "More" menu options.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useMemo, type MouseEvent } from 'react'
import { useSessionStore } from '../../../stores/session'
import { usePrefs } from '../../../stores/preferences'
import { dp } from '../../../theme/scale'
import { contextMenuPoint, type MenuAt } from '../../../ui'
import type { DisplayToggle } from '../../common/itemText'
import type { ItemMenuOptions } from '../../common/itemMenu'
import { logoUrl } from '../../common/logo'
import { useTranslate } from '../../common/useTranslate'
import { useLocalTrailers } from './detailQueries'
import { hasSavedChoices, type ChosenStreams } from '../../common/streams'
import { localTrailers, remoteTrailers } from '../../common/trailers'

/** Local trailers first, then the remote ones (SeriesViewModel.kt:224-227). */
export function useTrailers(item: BaseItemDto) {
  const { t } = useTranslate()
  const local = useLocalTrailers(item)
  return useMemo(
    () => [...localTrailers(local.data ?? [], t('trailers', { count: 1 })), ...remoteTrailers(item, t('trailers', { count: 1 }))],
    [local.data, item, t],
  )
}

export function useDisplayToggles() {
  return usePrefs('displayToggles') as readonly DisplayToggle[]
}

/** The item's logo for a detail header, sized for 60dp at this screen's pixel ratio; null when there is none. */
export function useLogoUrl(item: BaseItemDto) {
  const baseUrl = useSessionStore((s) => s.current?.api.basePath ?? null)
  return logoUrl(baseUrl, item, Math.round(dp(60) * (window.devicePixelRatio || 1)))
}

/**
 * Web (owner, d14): a mouse right-click on a film's or episode's title opens its More menu at the pointer. A finger
 * keeps the browser's own long-press.
 */
export const titleMenu = (open: (at: MenuAt) => void) => (e: MouseEvent<HTMLElement>) => {
  const at = contextMenuPoint(e)
  if (!at) return
  e.preventDefault()
  open(at)
}

/** The "More" menu of a detail page: the stream choices of the chosen version, no "Go to" (the item is on screen). */
export function detailMenuOptions(chosen: ChosenStreams | null | undefined, onDelete?: (item: BaseItemDto) => void): ItemMenuOptions {
  return { showGoTo: false, showStreamChoices: true, chosenSourceId: chosen?.source.Id, canClearChosenStreams: hasSavedChoices(chosen), onDelete }
}
