// The music library's Recommended tab: the browse Recommended tab with square titled cards and the music queue's Play key.
import { useMemo } from 'react'
import { useUserId } from '../../../api/session'
import { RecommendedTab } from '../../common/library/RecommendedTab'
import type { ItemDep } from '../../../api/itemCache'
import { CARD_HEIGHT } from '../../../lib/library/viewOptions'
import { viewOptions } from '../../common/rowViewOptions'
import { playItem } from '../service/musicService'
import { musicRecommendedRows } from './musicSources'

/** `HomeRowViewOptions(aspectRatio = SQUARE, heightDp = Cards.HEIGHT_EPISODE, showTitles = true)` (RecommendedMusic.kt). */
const VIEW = Object.freeze(viewOptions({ aspectRatio: 'SQUARE', heightDp: CARD_HEIGHT.episode, showTitles: true }))
const DEPS: ItemDep[] = ['favorite', 'played', 'deleted']

/** W/ui/components/RecommendedMusic.kt: Recently Released, Recently added, Top Rated and Suggestions (albums). */
export function RecommendedMusic({ libraryId, onScrolled }: { libraryId: string; onScrolled: (scrolled: boolean) => void }) {
  const userId = useUserId()
  const rows = useMemo(() => musicRecommendedRows(libraryId, userId), [libraryId, userId])
  return (
    <RecommendedTab
      parentId={libraryId}
      rows={rows}
      suggestionsKind="MusicAlbum"
      onScrolled={onScrolled}
      view={VIEW}
      onPlayKey={(item) => void playItem(item)}
      deps={DEPS}
    />
  )
}
