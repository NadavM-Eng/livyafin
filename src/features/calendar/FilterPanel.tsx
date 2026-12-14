// The filter panel (a pop-up on wide screens, a bottom sheet on phones): Any / All / Hide, release types, status, collapse and unmonitored, and the count; changes apply at once.
import clsx from 'clsx'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../ui/web/WebButton'
import { CheckBox } from '../../ui/web/CheckBox'
import { ChipGroup } from '../../ui/web/ChipGroup'
import cal from '../../ui/webLook/webLook.module.css'
import styles from './FilterPanel.module.css'
import { CHIP_KEYS } from './filterText'
import { TypeMark } from './TypeMark'
import type { CalendarFilter } from './types'
import type { CalendarState } from './useCalendarState'
import { LineIcon } from '../../ui/web/LineIcon'

export type FilterPanelProps = {
  state: CalendarState
  locale: string
  /** Releases shown and in total in the period. */
  shown: number
  total: number
  monthView: boolean
  /** The account is linked to Seerr: "My requests" can be ticked. */
  requestsLinked: boolean
  /** The admin forces "only requested": the row is hidden. */
  requestsForced: boolean
  showAnime: boolean
  /** Phone sheet: the "Show N releases" button that closes it. */
  onShow?: () => void
}

const TYPES: CalendarFilter[] = ['cinema', 'digital', 'physical', 'episode']

export function FilterPanel({ state, shown, total, monthView, requestsLinked, requestsForced, showAnime, onShow }: FilterPanelProps) {
  const { t } = useTranslation()
  const f = state.filters
  const on = (c: CalendarFilter) => f.chips.includes(c)
  const kindOf = (c: CalendarFilter) => (c === 'anime' ? 'anime' : (c as 'cinema' | 'digital' | 'physical' | 'episode'))
  const types = showAnime ? [...TYPES, 'anime' as const] : TYPES
  return (
    <div className={clsx(styles.panel, onShow && styles.sheet)} data-calendar-filters>
      <div className={styles.head}>
        <h2 className={styles.heading}>{t('web_calendar_filters')}</h2>
        <WebButton kind="text" onClick={state.clearAll} data-calendar-clear>
          {t('web_calendar_clear_all')}
        </WebButton>
      </div>

      <div className={styles.section}>
        <span className={styles.caption}>{t('web_calendar_match')}</span>
        <div className={styles.matchRow}>
          <ChipGroup
            label={t('web_calendar_match')}
            options={[
              { value: 'any', label: t('web_calendar_match_or') },
              // "all of these" needs two types ticked
              { value: 'all', label: t('web_calendar_match_and'), disabled: f.chips.length < 2 },
            ]}
            value={f.mode}
            onChange={state.setMode}
          />
          <CheckBox checked={f.not} onChange={state.setNot} data-calendar-chip="not">
            {t('web_calendar_match_not')}
          </CheckBox>
        </div>
      </div>

      <div className={styles.section}>
        <span className={styles.caption}>{t('web_calendar_release_type')}</span>
        {types.map((c) => (
          <CheckBox key={c} checked={on(c)} onChange={() => state.toggleChip(c)} data-calendar-chip={c}>
            <span className={styles.marked}>
              <TypeMark kind={kindOf(c)} />
              {t(CHIP_KEYS[c])}
            </span>
          </CheckBox>
        ))}
      </div>

      <div className={styles.section}>
        <span className={styles.caption}>{t('web_calendar_status')}</span>
        <CheckBox checked={on('available')} onChange={() => state.toggleChip('available')} data-calendar-chip="available">
          <span className={styles.marked}>
            <span className={styles.playMark}>
              <LineIcon name="playFilled" size={12} />
            </span>
            {t('web_calendar_in_library')}
          </span>
        </CheckBox>
        {!requestsForced && (
          <CheckBox
            checked={on('requested')}
            disabled={!requestsLinked}
            tip={requestsLinked ? undefined : t('web_calendar_my_requests_unlinked')}
            onChange={() => state.toggleChip('requested')}
            data-calendar-chip="requested"
          >
            <span className={styles.marked}>
              <LineIcon name="bell" size={13} className={styles.bell} />
              {t('web_calendar_my_requests')}
            </span>
          </CheckBox>
        )}
      </div>

      <hr className={styles.rule} />
      <div className={styles.section}>
        <CheckBox checked={state.collapse} onChange={state.setCollapse} data-calendar-chip="collapse">
          {t('web_calendar_collapse')}
        </CheckBox>
        <CheckBox checked={f.showUnmonitored} onChange={state.setShowUnmonitored} data-calendar-chip="unmonitored">
          {t('web_calendar_show_unmonitored')}
        </CheckBox>
      </div>
      <hr className={styles.rule} />
      <p className={clsx(cal.secondary, styles.count)} data-calendar-count>
        {t(monthView ? 'web_calendar_count_of' : 'web_calendar_count_of_period', { shown, total })}
      </p>
      {onShow && (
        <WebButton kind="primary" size={48} fullWidth onClick={onShow} data-calendar-show>
          {t('web_calendar_show_n', { count: shown })}
        </WebButton>
      )}
    </div>
  )
}
