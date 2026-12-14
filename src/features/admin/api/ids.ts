// The admin panel's one way to compare Jellyfin ids: lower case, no dashes, and an all-zero id is no id.
import { normalizeId } from '../../../lib/ids'

/** Lower case, no dashes: the activity log and the plugin write the same id in different forms. */
export function normaliseId(id: string | null | undefined): string | null {
  const s = normalizeId(id)
  return s && !/^0+$/.test(s) ? s : null
}
