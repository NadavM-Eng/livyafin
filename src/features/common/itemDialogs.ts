// App-wide item dialogs opened from any context menu or title page (media information, add to playlist, choose
// version / audio / subtitles); `<ItemDialogsHost />` renders the open one.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { create } from 'zustand'
import type { StreamChoiceKind } from './itemMenuHandlers'
import type { MediaInfo } from './mediaInfo'

export type OpenItemDialog =
  | { kind: 'mediaInfo'; info: MediaInfo; showFilePath?: boolean }
  | { kind: 'playlist'; item: BaseItemDto }
  | { kind: 'stream'; item: BaseItemDto; choice: StreamChoiceKind; onChosen?: () => void }

export const useItemDialogs = create<{ open: OpenItemDialog | null }>(() => ({ open: null }))

export function openItemDialog(d: OpenItemDialog) {
  useItemDialogs.setState({ open: d })
}

export function closeItemDialog() {
  useItemDialogs.setState({ open: null })
}
