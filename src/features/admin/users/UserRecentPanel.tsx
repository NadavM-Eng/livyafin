// One user's "Recently watched" panel (board P-User): what the person last played, with a link to all their plays in the Activity log.
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useNow } from '../../../lib/useNow'
import { useRecentlyWatched } from '../api/lastWatched'
import { useStatsSource } from '../api/statsQueries'
import { personActivity } from '../devices/useActivityParams'
import { Panel } from '../ui/Panel'
import styles from './Users.module.css'
import { WatchedLine } from './WatchedLine'
import { BlockEmpty, BlockError, BlockLoading } from '../ui/BlockStates'

export function UserRecentPanel({ userId }: { userId: string }) {
  const { t, i18n } = useTranslation()
  const recent = useRecentlyWatched(userId)
  const source = useStatsSource()
  const now = useNow(30_000)
  return (
    <Panel
      name="recent"
      title={t('web_admin_users_recent')}
      sub={source ? t(source === 'plugin' ? 'web_admin_users_recent_plugin' : 'web_admin_users_recent_core') : undefined}
      end={
        <Link to={personActivity(userId)} className={styles.headLink} data-focusable data-admin-person-activity>
          {t('web_admin_users_all_plays')}
        </Link>
      }
    >
      {recent.isError && !recent.data ? (
        <BlockError onRetry={() => void recent.refetch()} />
      ) : !recent.data ? (
        <BlockLoading />
      ) : recent.data.length === 0 ? (
        <BlockEmpty text={t('web_admin_users_recent_none')} />
      ) : (
        <ul className={styles.recent} data-admin-recent>
          {recent.data.map((w, i) => (
            <li key={`${w.itemId ?? 'gone'}-${w.at}-${i}`} className={styles.recentRow} data-admin-row>
              <WatchedLine watched={w} now={now} lang={i18n.language} />
            </li>
          ))}
        </ul>
      )}
    </Panel>
  )
}
