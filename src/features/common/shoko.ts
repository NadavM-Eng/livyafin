// Titles that come from Shoko (the Shokofin plugin): recognised from the title alone, and Shokofin asked whether Shoko answers only when an action on such a title needs to know (owner, d12b: nothing changes without Shoko).
import type { Api } from '@jellyfin/sdk'
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { rawRequest } from '../../api/raw'
import { httpStatus } from '../../lib/errors'

/** Shokofin's provider-id keys (Shokofin ExternalIds/ProviderNames.cs). */
const SHOKO_ID_KEYS = ['Shoko', 'Shoko Series', 'Shoko Group', 'Shoko Episode', 'Shoko File'] as const

/**
 * A Shoko title: it has a Shoko provider id, or its path is in Shokofin's folder tree ("[Shoko Series=N]"). Both,
 * because an Identify while Shoko is down strips the ids but never the path (2026-12-12).
 */
export function isShokoTitle(item: Pick<BaseItemDto, 'ProviderIds' | 'Path'>): boolean {
  const ids = item.ProviderIds ?? {}
  return SHOKO_ID_KEYS.some((k) => typeof ids[k] === 'string' && ids[k] !== '') || (item.Path ?? '').includes('[Shoko Series=')
}

export type ShokoAnswer = { status: number } | { failed: 'timeout' | 'network' }

/** Only Shokofin's own 502 (Shoko did not answer it) means down; a missing plugin, an error or no answer never blocks. */
export const shokoDown = (a: ShokoAnswer): boolean => 'status' in a && a.status === 502

export const SHOKO_CHECK_MS = 3000

/** GET /Shokofin/Host/Version (any signed-in user), given up after `timeoutMs`. */
export async function askShoko(api: Api, timeoutMs = SHOKO_CHECK_MS): Promise<ShokoAnswer> {
  const signal = AbortSignal.timeout(timeoutMs)
  try {
    const res = await rawRequest(api, { method: 'GET', url: '/Shokofin/Host/Version', signal })
    return { status: res.status }
  } catch (e) {
    const status = httpStatus(e)
    if (status != null) return { status }
    return { failed: signal.aborted ? 'timeout' : 'network' }
  }
}
