// The rows under a Seerr film or show page's header: its people (cast, then crew), "More like this" and "Recommended", each card opening its own Seerr page.
import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { DiscoverItem } from '../../api/seerr'
import { discoveredItemHref } from '../common/requests/links'
import { DiscoverPeopleRow } from './DiscoverPeopleRow'
import { DiscoverRow } from './DiscoverRow'

export function DiscoverDetailsRows({ people, similar, recommended }: { people: DiscoverItem[]; similar: UseQueryResult<DiscoverItem[]>; recommended: UseQueryResult<DiscoverItem[]> }) {
  const { t } = useTranslation()
  return (
    <>
      <DiscoverPeopleRow people={people} />
      <DiscoverRow title={t('more_like_this')} query={similar} hrefOf={discoveredItemHref} hideWhenEmpty />
      <DiscoverRow title={t('recommended')} query={recommended} hrefOf={discoveredItemHref} hideWhenEmpty />
    </>
  )
}
