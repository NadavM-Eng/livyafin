// The Manage tab: refresh the title's metadata (the shared dialog), and delete it with its files.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { RefreshDialog } from '../common/RefreshDialog'
import { isShokoTitle } from '../common/shoko'
import { DeletePanel } from './DeletePanel'
import styles from './ItemEdit.module.css'
import { itemTitleOf } from './itemTitle'
import { WebButton } from '../../ui/web/WebButton'

export function ManageTab({ item }: { item: BaseItemDto }) {
  const { t } = useTranslation()
  const [refreshing, setRefreshing] = useState(false)
  return (
    <>
      <section className={styles.section}>
        <h2 className={styles.sectionTitle}>{t('web_item_edit_refresh')}</h2>
        <div className={styles.row}>
          <WebButton kind="default" onClick={() => setRefreshing(true)}>{t('web_refresh_open')}</WebButton>
        </div>
        {refreshing && <RefreshDialog target={{ id: item.Id ?? '', name: itemTitleOf(item), shoko: isShokoTitle(item) }} onClose={() => setRefreshing(false)} />}
      </section>
      <DeletePanel item={item} />
    </>
  )
}
