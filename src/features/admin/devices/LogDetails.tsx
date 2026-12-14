// A log row's details (board S-Devices-Playback): opened by a click on the row or Enter, under the row on the raised surface: when, what the server says, the address, the log type and severity, and Copy details; Escape or × closes it and gives focus back to the row.
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { menuPositionBelow } from '../../../ui/lib/menuPosition'
import { useAnchoredOverlay } from '../../../ui/lib/useAnchoredOverlay'
import { WebButton } from '../../../ui/web/WebButton'
import { LineIcon } from '../../../ui/web/LineIcon'
import { copyWithNotice } from '../ui/notices'
import { addressIn, type ActivityEvent } from './activityModel'
import styles from './LogDetails.module.css'

export function LogDetails({ event, title, anchor, onClose }: { event: ActivityEvent; title: string; anchor: HTMLElement; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  // Back, a press outside and a resize close it; focus goes back to the row
  const { ref: box, style: placed } = useAnchoredOverlay({
    open: true,
    anchor,
    onClose,
    place: (row, size) => {
      const p = menuPositionBelow(row, size)
      // under the row, from its start (the row is wide: centred on the start part)
      return { left: Math.max(8, Math.min(p.left + 60, window.innerWidth - size.width - 8)), top: p.top }
    },
  })
  // the panel itself takes focus once placed (Escape and Tab start from it)
  const shown = placed.visibility !== 'hidden'
  useEffect(() => {
    if (shown) box.current?.focus({ preventScroll: true })
  }, [shown, box])
  // a scroll moves the row away from its details: close them
  useEffect(() => {
    const away = () => onClose()
    window.addEventListener('scroll', away, true)
    return () => window.removeEventListener('scroll', away, true)
  }, [onClose])

  const when = new Intl.DateTimeFormat(i18n.language, { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(event.at))
  const says = event.kind === 'play' ? null : (event.text ?? null)
  const address = addressIn(event.note)
  const type = [event.type, event.severity].filter(Boolean).join(' · ')
  const rows: [string, string][] = [
    [t('web_admin_devices_detail_when'), when],
    ...(says ? [[t('web_admin_devices_detail_says'), `“${says}”`] as [string, string]] : []),
    ...(event.note && event.note !== address && !address ? [[t('web_admin_devices_detail_note'), event.note] as [string, string]] : []),
    ...(address ? [[t('web_admin_devices_detail_address'), address] as [string, string]] : []),
    ...(type ? [[t('web_admin_devices_detail_type'), type] as [string, string]] : []),
  ]
  const copy = () => copyWithNotice([title, ...rows.map(([k, v]) => `${k}: ${v}`)].join('\n'), t('web_admin_devices_detail_copied'))

  return createPortal(
    <div
      ref={box}
      role="dialog"
      aria-label={title}
      tabIndex={-1}
      className={styles.box}
      style={placed}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault()
          e.stopPropagation()
          onClose()
        }
      }}
      data-admin-log-details
    >
      <div className={styles.head}>
        <span className={styles.title}>{title}</span>
        <button type="button" className={styles.close} aria-label={t('web_admin_close')} onClick={onClose}>
          <LineIcon name="close" size={18} />
        </button>
      </div>
      <dl className={styles.rows}>
        {rows.map(([k, v]) => (
          <div key={k} className={styles.row}>
            <dt>{k}</dt>
            <dd dir="auto">{v}</dd>
          </div>
        ))}
      </dl>
      <div className={styles.actions}>
        <WebButton kind="text" onClick={copy} data-admin-log-copy>
          <LineIcon name="copy" />
          {t('web_admin_devices_detail_copy')}
        </WebButton>
      </div>
    </div>,
    document.body,
  )
}
