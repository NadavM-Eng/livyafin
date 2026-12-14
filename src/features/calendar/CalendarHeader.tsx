// The Calendar's header: previous/next, the period title and Today on the start side; the view button (its menu) and the filter button (its panel, a sheet on phones) on the end side.
import clsx from 'clsx'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../ui/web/WebButton'
import cal from '../../ui/webLook/webLook.module.css'
import styles from './CalendarHeader.module.css'
import { CalModal } from './CalModal'
import { Popover } from '../../ui/web/Popover'
import { FilterPanel, type FilterPanelProps } from './FilterPanel'
import { CALENDAR_VIEWS, type CalendarView } from './types'
import { ViewMenu } from './ViewMenu'
import { LineIcon } from '../../ui/web/LineIcon'

export type CalendarHeaderProps = {
  title: string
  view: CalendarView
  phone: boolean
  onPrevious: () => void
  onNext: () => void
  onToday: () => void
  onView: (v: CalendarView) => void
  /** Ticked chips (the filter button's count). */
  activeFilters: number
  filterPanel: Omit<FilterPanelProps, 'onShow'>
  /** Set by the page to open the filter panel from elsewhere ("Edit filters"). */
  filterOpen: boolean
  onFilterOpen: (open: boolean) => void
}

export function CalendarHeader(p: CalendarHeaderProps) {
  const { t } = useTranslation()
  const [viewOpen, setViewOpen] = useState(false)
  // the buttons the pop-ups hang from (state, not refs: the pop-ups read them while rendering)
  const [viewBtn, setViewBtn] = useState<HTMLElement | null>(null)
  const [filterBtn, setFilterBtn] = useState<HTMLElement | null>(null)
  const viewLabel = t(`web_calendar_view_${p.view}`)

  const nav = (
    <>
      <span className={styles.pair}>
        <WebButton kind="text" icon label={t('web_calendar_previous')} title={t('web_calendar_previous')} data-calendar-step="previous" onClick={p.onPrevious}>
          <span className={cal.mirror}>
            <LineIcon size={20} name="chevronStart" />
          </span>
        </WebButton>
        <WebButton kind="text" icon label={t('web_calendar_next')} title={t('web_calendar_next')} data-calendar-step="next" onClick={p.onNext}>
          <span className={cal.mirror}>
            <LineIcon size={20} name="chevronEnd" />
          </span>
        </WebButton>
      </span>
      <h1 className={clsx(p.phone ? styles.titlePhone : styles.titleWide, styles.title)} data-calendar-period>
        {p.title}
      </h1>
    </>
  )
  const today = (
    <WebButton kind="outline" data-calendar-step="today" onClick={p.onToday}>
      {t('web_calendar_today')}
    </WebButton>
  )
  const viewButton = (
    <WebButton
      kind="outline"
      ref={setViewBtn}
      aria-haspopup="menu"
      open={viewOpen}
      data-calendar-view-button
      onClick={() => setViewOpen((o) => !o)}
    >
      <span className={styles.viewLabel}>
        {viewLabel}
        <LineIcon name={viewOpen ? 'chevronUp' : 'chevronDown'} size={16} />
      </span>
    </WebButton>
  )
  const filterButton = (
    <WebButton
      ref={setFilterBtn}
      kind={p.activeFilters > 0 ? 'outline' : 'text'}
      icon={p.activeFilters === 0}
      aria-haspopup="dialog"
      open={p.filterOpen}
      label={p.activeFilters > 0 ? t('web_calendar_filters_on', { count: p.activeFilters }) : t('web_calendar_filters')}
      title={t('web_calendar_filters')}
      data-calendar-filter-button
      className={clsx(p.activeFilters > 0 && styles.filterOn)}
      onClick={() => p.onFilterOpen(!p.filterOpen)}
    >
      <LineIcon size={20} name="filter" />
      {p.activeFilters > 0 ? (
        <span className={styles.count} dir="ltr">
          {p.activeFilters}
        </span>
      ) : undefined}
    </WebButton>
  )

  return (
    <div className={clsx(styles.header, p.phone && styles.phone)} data-calendar-header>
      {p.phone ? (
        <>
          <div className={styles.row}>
            {nav}
            <span className={styles.spacer} />
            {today}
          </div>
          <div className={styles.row}>
            {viewButton}
            <span className={styles.spacer} />
            {filterButton}
          </div>
        </>
      ) : (
        <div className={styles.row}>
          {nav}
          {today}
          <span className={styles.spacer} />
          {viewButton}
          {filterButton}
        </div>
      )}
      {viewOpen && viewBtn && (
        <ViewMenu at={viewBtn} align={p.phone ? 'start' : 'end'} views={CALENDAR_VIEWS} current={p.view} onPick={p.onView} onClose={() => setViewOpen(false)} />
      )}
      {p.phone ? (
        <CalModal open={p.filterOpen} onClose={() => p.onFilterOpen(false)} label={t('web_calendar_filters')} data-calendar-popup="filters">
          <FilterPanel {...p.filterPanel} onShow={() => p.onFilterOpen(false)} />
        </CalModal>
      ) : (
        <Popover
          open={p.filterOpen}
          anchor={filterBtn}
          onClose={() => p.onFilterOpen(false)}
          align="end"
          label={t('web_calendar_filters')}
          className={cal.cal}
          data-calendar-popup="filters"
        >
          <FilterPanel {...p.filterPanel} />
        </Popover>
      )}
    </div>
  )
}
