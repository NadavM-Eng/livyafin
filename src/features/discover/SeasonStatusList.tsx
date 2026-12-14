import { useTranslation } from 'react-i18next'
import { withCount } from '../../i18n'
import { ltr } from '../../lib/bidi'
import { AvailabilityBadge } from '../../ui'
import { STATUS_MARK, type RowStatus, type SeasonRow } from '../common/requests/requestStatus'
import { STATUS_KEY } from '../common/requests/requestText'
import styles from './DiscoverDetails.module.css'

/**
 * Per-season status at a glance, from Request content's season model (the seasons dialog's own rows). Upstream's
 * seasons row on this page is commented out (DiscoverSeriesDetails.kt).
 */
export function SeasonStatusList({ seasons }: { seasons: readonly SeasonRow[] }) {
  const { t } = useTranslation()
  if (seasons.length === 0) return null
  return (
    <section className={styles.seasons} aria-label={t('web_seerr_season_status')}>
      <h2 className={styles.seasonsTitle}>{withCount(t('tv_seasons'), seasons.length)}</h2>
      <ul className={styles.seasonChips} role="list">
        {seasons.map((s) => (
          <li key={s.n} className={styles.seasonChip}>
            {STATUS_MARK[s.status] ? <AvailabilityBadge availability={STATUS_MARK[s.status]} label={t(STATUS_KEY[s.status as Exclude<RowStatus, 'none'>])} /> : <span className={styles.badgeSlot} />}
            <span>{t('web_request_season_n', { n: ltr(s.n) })}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
