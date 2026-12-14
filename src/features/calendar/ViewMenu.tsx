// The view menu: Day, Week, Month and Agenda with their keys (D, W, M, A) and a check on the current one; List is the only layout.
import { useTranslation } from 'react-i18next'
import cal from '../../ui/webLook/webLook.module.css'
import { Menu } from '../../ui/web/Menu'
import { VIEW_KEYS } from './calendarShortcuts'
import type { CalendarView } from './types'

const ORDER: CalendarView[] = ['day', 'week', 'month', 'agenda']

export type ViewMenuProps = {
  at: HTMLElement
  /** The button's end edge on a computer, its start on a phone (the button sits at the start there). */
  align: 'start' | 'end'
  views: readonly CalendarView[]
  current: CalendarView
  onPick: (v: CalendarView) => void
  onClose: () => void
}

export function ViewMenu({ at, align, views, current, onPick, onClose }: ViewMenuProps) {
  const { t } = useTranslation()
  return (
    <Menu
      at={at}
      align={align}
      label={t('web_calendar_view')}
      itemMarker="calendar-view"
      className={cal.cal}
      data-calendar-popup="view"
      onClose={onClose}
      items={ORDER.filter((v) => views.includes(v)).map((v) => ({
        id: v,
        label: t(`web_calendar_view_${v}`),
        checked: v === current,
        initial: v === current,
        shortcut: VIEW_KEYS[v],
        run: () => onPick(v),
      }))}
    />
  )
}
