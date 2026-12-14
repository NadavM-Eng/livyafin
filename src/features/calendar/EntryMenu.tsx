// The right-click menu of an entry (long-press on touch): a caption, Play, Details, Go to show or film, Go to episode, then Request; actions that don't apply stay visible, disabled, with the reason.
import cal from '../../ui/webLook/webLook.module.css'
import type { OverlayAnchor } from '../../ui/lib/useAnchoredOverlay'
import { Menu, type MenuItem } from '../../ui/web/Menu'
import { useCalendarUi } from './calendarUiContext'
import { entryCode } from './entryText'
import type { CalendarEntry } from './types'
import { useTranslation } from 'react-i18next'
import { LineIcon } from '../../ui/web/LineIcon'

export type EntryMenuProps = {
  entry: CalendarEntry
  at: OverlayAnchor
  onClose: () => void
}

export function EntryMenu({ entry, at, onClose }: EntryMenuProps) {
  const ui = useCalendarUi()
  const { t } = useTranslation()
  const a = ui.actions
  const code = entryCode(entry)
  const isSeries = entry.event.type === 'Series'
  const block = a.requestBlock(entry, ui.requested)
  const requestLabel =
    block === 'library'
      ? t('web_calendar_request_in_library')
      : block === 'requested'
        ? t('web_calendar_request_requested')
        : block === 'unlinked'
          ? t('web_calendar_request_unlinked')
          : block === 'notAllowed' || block === 'noId'
            ? t('web_calendar_request_not_allowed')
            : t('web_calendar_request')
  const items: MenuItem[] = [
    { id: 'play', icon: 'playFilled', disabled: !a.canPlay(entry), label: a.canPlay(entry) ? t('web_calendar_play') : t('web_calendar_play_unavailable'), run: () => void a.play(entry) },
    { id: 'details', icon: 'info', label: t('web_calendar_details'), run: () => ui.openDetails(entry) },
    {
      id: 'title',
      icon: (
        <span className={cal.mirror}>
          <LineIcon name="open" size={18} />
        </span>
      ),
      label: isSeries ? t('web_calendar_go_show') : t('web_calendar_go_film'),
      run: () => void a.goToTitle(entry),
    },
    ...(isSeries
      ? [
          {
            id: 'episode',
            icon: 'episode' as const,
            disabled: !a.canGoToEpisode(entry),
            label: a.canGoToEpisode(entry) ? t('web_calendar_go_episode') : t('web_calendar_go_episode_unavailable'),
            run: () => void a.goToEpisode(entry),
          },
        ]
      : []),
    { id: 'request', icon: 'request', disabled: block != null, lineBefore: true, label: requestLabel, run: () => void a.request(entry) },
  ]
  return (
    <Menu
      at={at}
      items={items}
      label={entry.event.title}
      itemMarker="calendar-action"
      className={cal.cal}
      data-calendar-popup="menu"
      data-calendar-menu={entry.key}
      header={
        <>
          <span dir="auto">{entry.event.title}</span>
          {code && (
            <>
              {' · '}
              <bdi dir="ltr">{code}</bdi>
            </>
          )}
        </>
      }
      onClose={onClose}
    />
  )
}
