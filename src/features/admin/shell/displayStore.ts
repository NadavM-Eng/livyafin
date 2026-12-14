// The admin panel's display choices (now: lines between rows, for more contrast), saved in this browser per server and user (localStorage); off until chosen.
import { useCallback } from 'react'
import { createPerUserStore, parseSavedMap } from '../ui/perUserStore'

export interface AdminDisplay {
  /** Thin lines between the rows of every admin panel and list. */
  rowLines: boolean
}

const DEFAULT_DISPLAY: AdminDisplay = { rowLines: false }

/** Only true/false values of known names are kept. */
const clean = (value: unknown): AdminDisplay | null => (typeof value === 'object' && value !== null ? { rowLines: (value as { rowLines?: unknown }).rowLines === true } : null)

export const parseSavedDisplay = (raw: string | null): Record<string, AdminDisplay> => parseSavedMap(raw, clean)

const useSaved = createPerUserStore('wholphin.admin.display.v1', clean)

/** The signed-in user's display choices and the function that changes one. */
export function useAdminDisplay(): [AdminDisplay, (patch: Partial<AdminDisplay>) => void] {
  const [saved, update] = useSaved()
  const change = useCallback((patch: Partial<AdminDisplay>) => update((current) => ({ ...(current ?? DEFAULT_DISPLAY), ...patch })), [update])
  return [saved ?? DEFAULT_DISPLAY, change]
}
