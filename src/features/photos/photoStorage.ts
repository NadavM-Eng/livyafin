// Local persistence of the photo pages, keyed by server + user like upstream's Room tables: playback_effects (the
// slideshow colour filter per photo / per album; W/data/model/PlaybackEffect.kt), and the move of the photo pages'
// old LibraryDisplayInfo store to the library grid's.
import type { ItemSortBy } from '@jellyfin/sdk/lib/generated-client/models'
import { normalizeId } from '../../lib/ids'
import { readJson, removeKey, writeJson } from '../../lib/storage'
import { useSessionStore } from '../../stores/session'
import { loadDisplayInfo, saveDisplayInfo } from '../../lib/library/displayInfo'
import { DEFAULT_SORT } from '../../lib/library/sort'
import { decodeViewOptions } from '../../lib/library/viewOptions'
import { readFilter } from './photoQuery'
import { normalizeFilter, type ImageFilter } from './slideshowModel'

function userScope(): string | null {
  const cur = useSessionStore.getState().current
  if (!cur) return null
  return `${normalizeId(cur.server.id)}:${normalizeId(cur.user.id)}`
}

// ---------------------------------------------------------------------------------------------
// Sort, filter and view options from before the photo pages used the library grid

type OldDisplayInfo = { sort?: unknown; direction?: unknown; filter?: unknown; viewOptions?: unknown }

/**
 * Before they used the library grid, the photo pages kept every folder's sort, filter and view options in one map
 * per user (`wholphin.photos.display.v1.<server>:<user>`); the grid keeps them per folder (browse `displayInfo.ts`).
 * A folder without its own entry there gets the old one, once, and the old one goes.
 */
export function migrateDisplayInfo(serverId: string, userId: string, itemId: string): void {
  if (loadDisplayInfo(serverId, userId, itemId)) return
  const key = `wholphin.photos.display.v1.${normalizeId(serverId)}:${normalizeId(userId)}`
  const store = readJson<Record<string, OldDisplayInfo>>(key)
  const id = normalizeId(itemId)
  const old = store?.[id]
  if (!store || !old) return
  saveDisplayInfo(serverId, userId, itemId, {
    sort: {
      sort: typeof old.sort === 'string' ? (old.sort as ItemSortBy) : DEFAULT_SORT.sort,
      direction: old.direction === 'Descending' ? 'Descending' : 'Ascending',
    },
    filter: readFilter(old.filter),
    viewOptions: decodeViewOptions(old.viewOptions),
  })
  delete store[id]
  if (Object.keys(store).length > 0) writeJson(key, store)
  else removeKey(key)
}

// ---------------------------------------------------------------------------------------------
// Colour filters (playback_effects: PHOTO per image, PHOTO_ALBUM per album)

export type EffectType = 'PHOTO' | 'PHOTO_ALBUM'

const effectsKey = (scope: string) => `wholphin.photos.effects.v1.${scope}`

export function loadImageFilter(itemId: string, type: EffectType): ImageFilter | null {
  const scope = userScope()
  if (!scope) return null
  const store = readJson<Record<string, unknown>>(effectsKey(scope))
  return normalizeFilter(store?.[`${type}:${normalizeId(itemId)}`])
}

export function saveImageFilter(itemId: string, type: EffectType, filter: ImageFilter): boolean {
  const scope = userScope()
  if (!scope) return false
  const key = effectsKey(scope)
  const store = readJson<Record<string, unknown>>(key) ?? {}
  store[`${type}:${normalizeId(itemId)}`] = filter
  writeJson(key, store)
  return true
}
