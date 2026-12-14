import type { UseQueryResult } from '@tanstack/react-query'
import { pictureAt, type DiscoverGenre } from '../../api/seerr'
import { GenreCard, ItemRow } from '../../ui'
import { hoverIntentProps, useHoverIntent } from '../common/hoverIntent'
import { useLinkClick } from '../common/links'
import { DiscoverRowState } from './DiscoverRowState'

export type DiscoverGenreRowProps = {
  title: string
  query: Pick<UseQueryResult<DiscoverGenre[]>, 'data' | 'error' | 'isPending' | 'isError'>
  hrefOf: (genre: DiscoverGenre) => string
  onActive?: (genre: DiscoverGenre, index: number) => void
  restoreKey?: string
}

/** Genre-card height `Cards.heightEpisode` (128dp), 16:9. */
const CARD_HEIGHT = 128

/** Upstream `DiscoverGenreRow`: colored genre cards over a random backdrop of the genre. */
export function DiscoverGenreRow({ title, query, hrefOf, onActive, restoreKey }: DiscoverGenreRowProps) {
  const link = useLinkClick()
  // Mouse hover takes the header and backdrop only after the shared intent delay; keyboard focus is immediate.
  const hover = useHoverIntent<number>()
  if (query.isError || query.isPending) return <DiscoverRowState title={title} query={query} />
  const genres = query.data ?? []
  const width = (CARD_HEIGHT * 16) / 9
  return (
    <ItemRow
      title={title}
      count={genres.length}
      itemWidth={width}
      restoreKey={restoreKey}
      getItemKey={(i) => genres[i].id}
      renderItem={(i) => (
        <div
          dir="auto"
          {...hoverIntentProps(hover, i, onActive && (() => onActive(genres[i], i)))}
        >
          <GenreCard
            id={String(genres[i].id)}
            name={genres[i].name}
            imageSrc={pictureAt(genres[i].imageUrl, width)}
            width={width}
            href={hrefOf(genres[i])}
            onClick={link(hrefOf(genres[i]))}
            surfaceProps={{ 'data-index': i }}
          />
        </div>
      )}
    />
  )
}
