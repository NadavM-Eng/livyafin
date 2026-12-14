import { useTranslation } from 'react-i18next'
import { pictureAt, type DiscoverItem } from '../../api/seerr'
import { ItemRow, PersonCard } from '../../ui'
import { useLinkClick } from '../common/links'
import { discoveredItemHref } from '../common/requests/links'

/** A person card's width (dp). */
const PERSON_DP = 108

/** `DiscoverPersonRow`: "People", cast then crew, 108dp circle cards; always opens the Seerr person page. */
export function DiscoverPeopleRow({ people }: { people: DiscoverItem[] }) {
  const { t } = useTranslation()
  const link = useLinkClick()
  if (people.length === 0) return null
  return (
    <ItemRow
      title={t('people_title')}
      count={people.length}
      itemWidth={PERSON_DP}
      getItemKey={(i) => `${people[i].id}-${i}`}
      renderItem={(i) => (
        <div dir="auto">
          <PersonCard
            name={people[i].title}
            role={people[i].subtitle}
            imageSrc={pictureAt(people[i].posterUrl, PERSON_DP)}
            href={discoveredItemHref(people[i])}
            onClick={link(discoveredItemHref(people[i]))}
          />
        </div>
      )}
    />
  )
}
