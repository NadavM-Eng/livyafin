import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useEffect, useMemo } from 'react'
import { submitBackdrop } from '../../../app/backdrop'
import { useNav } from '../../../app/nav'
import { menuFrom } from '../../../ui'
import { CARD_HEIGHT } from '../../../lib/library/viewOptions'
import { useItemContextMenu } from '../../common/useItemContextMenu'
import { useTranslate } from '../../common/useTranslate'
import { DetailHeader } from '../common/DetailHeader'
import { DetailPlayButtons } from '../common/DetailPlayButtons'
import { ChaptersRow } from '../common/ChaptersRow'
import { ExtrasRow } from '../common/ExtrasRow'
import { PeopleRow } from '../common/PeopleRow'
import { PosterItemsRow } from '../common/PosterItemsRow'
import { useChosenStreams } from '../../common/useChosenStreams'
import { useSimilarItems } from '../common/detailQueries'
import { useSpecialFeatures } from '../../common/specialFeatures'
import { peopleOf } from '../../common/detailText'
import { groupExtras } from '../common/extras'
import { openItemDialog } from '../../common/itemDialogs'
import { mediaInfoOf } from '../../common/mediaInfo'
import { detailMenuOptions, titleMenu, useTrailers } from '../common/detailShared'
import { useThemeSong } from '../../common/themeMusic'
import { useCanDelete, useDeleteAndGoBack } from '../common/useDetailActions'
import styles from '../common/DetailPage.module.css'
import { DetailDiscoverRow } from '../../discover/DetailDiscover'

/**
 * Upstream `MovieDetails` (W/ui/detail/movie/MovieDetails.kt), also used for Video and MusicVideo: header,
 * play buttons, then People, Chapters, Extras, More like this and the Seerr "Discover" row (each only when non-empty).
 */
export function MovieDetails({ item }: { item: BaseItemDto }) {
  const { t } = useTranslate()
  const go = useNav()
  const id = item.Id ?? ''
  const chosen = useChosenStreams(item)
  const canDelete = useCanDelete(item)
  const deleteAndBack = useDeleteAndGoBack()
  const menu = useItemContextMenu()
  const moreOptions = detailMenuOptions(chosen, (i) => void deleteAndBack(i))
  // extras are asked for only when the title has some (the item carries SpecialFeatureCount)
  const extrasQ = useSpecialFeatures(id, item.SpecialFeatureCount !== 0)
  const similarQ = useSimilarItems(id)

  useEffect(() => submitBackdrop(item), [item])
  useThemeSong(id)

  const trailers = useTrailers(item)
  const extras = useMemo(() => groupExtras(t, extrasQ.data ?? []), [extrasQ.data, t])
  const people = useMemo(() => peopleOf(item), [item])

  const play = (ms: number) => go.play(id, { t: ms })

  return (
    <div className={styles.page}>
      <div className={styles.headerBlock} data-focus-scroll-anchor>
        <DetailHeader
          item={item}
          variant="movie"
          chosen={chosen}
          onOverview={() => openItemDialog({ kind: 'mediaInfo', info: mediaInfoOf(item) })}
          onTitleMenu={titleMenu((at) => menu.open(item, at, moreOptions))}
        />
        <DetailPlayButtons
          item={item}
          initialFocus
          onPlay={play}
          trailers={trailers}
          canDelete={canDelete}
          onConfirmDelete={() => void deleteAndBack(item)}
          navigate={(p) => go.to(p)}
          onMore={(button) => menu.open(item, menuFrom(button), moreOptions)}
        />
      </div>
      <PeopleRow people={people} itemId={id} restoreKey={`detail-people:${id}`} />
      <ChaptersRow itemId={id} chapters={item.Chapters ?? []} onPlay={play} restoreKey={`detail-chapters:${id}`} />
      <ExtrasRow extras={extras} restoreKey={`detail-extras:${id}`} />
      <PosterItemsRow
        title={t('more_like_this')}
        items={similarQ.data}
        height={item.Type === 'Movie' ? CARD_HEIGHT.poster : CARD_HEIGHT.episode}
        menu={menu}
        menuOptions={{ showGoTo: true }}
        restoreKey={`detail-similar:${id}`}
      />
      <DetailDiscoverRow item={item} restoreKey={`detail-discover:${id}`} />
      {menu.element}
    </div>
  )
}
