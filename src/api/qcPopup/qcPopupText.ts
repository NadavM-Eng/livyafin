// Words for the "Someone wants to sign in as you" pop-up: the asking device from the closed list, "2 minutes ago", the countdown and the pause's end.
import type { TFunction } from 'i18next'
import { formatClock } from '../../lib/format'
import { relativeTime } from '../../lib/relativeTime'
import type { QcDevice } from './types'

/**
 * Security review 4, Q1: only translated words from the closed list; nothing the asking device wrote. Each case has a
 * sentence of its own, so a language can word it whole: Hebrew starts every label with a Hebrew word ("דפדפן Chrome
 * בטלוויזיה"), so a quote mark around it never sits beside a Latin brand name, where it reads as the wrong one.
 */
export function qcDeviceLabel(t: TFunction, d: QcDevice): string {
  if (d.browser === 'other' && d.system === 'other') return t('web_qc_device_unknown')
  if (d.browser === 'other') return d.system === 'tv' ? t('web_qc_device_tv_any') : t('web_qc_device_any', { system: t(`web_qc_system_${d.system}`) })
  const browser = t(`web_qc_browser_${d.browser}`)
  if (d.system === 'other') return t('web_qc_device_browser', { browser })
  if (d.system === 'tv') return t('web_qc_device_tv', { browser })
  return t('web_qc_device', { browser, system: t(`web_qc_system_${d.system}`) })
}

/** "now" under 45 seconds, else whole minutes ("2 minutes ago", "לפני 2 דקות"). */
export function qcAskedAgo(askedAt: number, now: number, lang: string): string {
  const s = Math.max(0, Math.round((now - askedAt) / 1000))
  return relativeTime(-s * 1000, lang, { units: ['minute'], nowUnder: 45_000 })
}

/** The countdown to the code's end, m:ss. */
export function qcTimeLeft(expiresAt: number, now: number): string {
  return formatClock(Math.max(0, Math.ceil((expiresAt - now) / 1000)) * 1000)
}

/** When the pause ends: a weekday and a time ("Wed 14:05"). */
export function qcPausedUntil(until: number, lang: string): string {
  return new Intl.DateTimeFormat(lang, { weekday: 'short', hour: 'numeric', minute: '2-digit' }).format(until)
}
