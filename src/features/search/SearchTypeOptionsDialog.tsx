import type { BaseItemKind } from '@jellyfin/sdk/lib/generated-client/models'
import type { Translate } from '../../lib/format'
import { Dialog, SwitchItem } from '../../ui'
import styles from './SearchPage.module.css'
import { searchTypeTitleKey } from './searchTypes'

type Props = {
  open: boolean
  t: Translate
  /** `possibleSearchableTypes` (exclusions ignored). */
  searchableTypes: readonly BaseItemKind[]
  excluded: readonly string[]
  discoverAvailable: boolean
  discoverEnabled: boolean
  onToggle: (type: BaseItemKind) => void
  onToggleDiscover: () => void
  onClose: () => void
}

/** `SearchTypeOptionsDialog` (W/ui/search/SearchTypeOptionsDialog.kt): BasicDialog at 3dp, a switch per type, then "Discover". */
export function SearchTypeOptionsDialog(p: Props) {
  const { t } = p
  return (
    <Dialog open={p.open} onClose={p.onClose} variant="basic" elevation={3} label={t('include_types')} className={styles.typeOptions}>
      <h2 className={styles.typeOptionsTitle}>{t('include_types')}</h2>
      <div className={styles.typeOptionsList}>
        {p.searchableTypes.map((type) => {
          const checked = !p.excluded.includes(type)
          return <SwitchItem key={type} checked={checked} onChange={() => p.onToggle(type)} headline={t(searchTypeTitleKey(type))} />
        })}
        {p.discoverAvailable && <SwitchItem checked={p.discoverEnabled} onChange={p.onToggleDiscover} headline={t('discover')} />}
      </div>
    </Dialog>
  )
}
