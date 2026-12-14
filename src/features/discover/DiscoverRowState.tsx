// What a Discover row shows while its list loads or when the list failed: the title with "Loading…", or the error message.
import type { UseQueryResult } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { ErrorMessage } from '../../ui'
import styles from './DiscoverRow.module.css'

export function DiscoverRowState({ title, query }: { title: string; query: Pick<UseQueryResult<unknown>, 'error' | 'isError'> }) {
  const { t } = useTranslation()
  if (query.isError) return <ErrorMessage title={t('web_seerr_error_occurred')} message={title} detail={query.error?.message} />
  return (
    <section className={styles.loading} aria-busy>
      <h2 className={styles.title}>{title}</h2>
      <p className={styles.loadingText}>{t('loading')}</p>
    </section>
  )
}
