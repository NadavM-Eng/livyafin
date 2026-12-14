// The one "refresh metadata" request (POST /Items/{id}/Refresh, administrators) behind every refresh in the app: a title from its menu or the editor, a whole library from the admin panel.
import type { Api } from '@jellyfin/sdk'
import type { MetadataRefreshMode } from '@jellyfin/sdk/lib/generated-client/models'
import { getLibraryApi } from '@jellyfin/sdk/lib/utils/api/library-api'

/** jellyfin-web's three modes: scan for new and changed files, search for missing metadata, replace all metadata. */
export type RefreshKind = 'scan' | 'missing' | 'replaceAll'
export const REFRESH_KINDS: readonly RefreshKind[] = ['scan', 'missing', 'replaceAll']

export interface RefreshChoice {
  kind: RefreshKind
  /** Deletes the existing pictures first and downloads them again (never with a plain scan). */
  replaceImages: boolean
  /** Makes the trickplay pictures again; only where the library makes them during scans (never with a plain scan). */
  replaceTrickplay: boolean
}

/** Starts the refresh; Jellyfin answers at once and works in the background (a folder includes everything in it). */
export async function refreshItem(api: Api, itemId: string, c: RefreshChoice): Promise<void> {
  const mode: MetadataRefreshMode = c.kind === 'scan' ? 'Default' : 'FullRefresh'
  await getLibraryApi(api).refreshItem({
    itemId,
    metadataRefreshMode: mode,
    imageRefreshMode: mode,
    replaceAllMetadata: c.kind === 'replaceAll',
    replaceAllImages: c.kind !== 'scan' && c.replaceImages,
    regenerateTrickplay: c.kind !== 'scan' && c.replaceTrickplay,
  })
}
