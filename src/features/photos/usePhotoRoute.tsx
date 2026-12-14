// Which photo page an item opens: the photo grid for photo libraries and albums, the viewer for a single photo.
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { lazy, type ReactNode } from 'react'
import { Navigate } from 'react-router'
import { nav } from '../../app/nav'

// Loaded when a photo folder opens, so other item and library pages do not download it (no Suspense boundary: see
// music/useMusicRoute.tsx).
const PhotoFolderPage = lazy(() => import('./PhotoFolderPage').then((m) => ({ default: m.PhotoFolderPage })))

/**
 * Route dispatch for photo kinds, for pages that loaded their item (library `/library/:itemId`, item `/item/:itemId`):
 * - a library with collection type photos / homevideos, or a PhotoAlbum -> PhotoFolderPage
 * - a Photo (item route only; upstream has no page for it) -> the viewer on its parent, opened on that photo
 * Returns null when the item is not a photo kind (the caller renders its own page).
 */
export function photoPageFor(item: BaseItemDto, route: 'library' | 'item'): ReactNode | null {
  const id = item.Id
  if (!id) return null
  const ct = item.CollectionType
  if ((route === 'library' && (ct === 'photos' || ct === 'homevideos') && item.Type !== 'Folder') || item.Type === 'PhotoAlbum') {
    return <PhotoFolderPage key={id} item={item} />
  }
  if (route === 'item' && item.Type === 'Photo' && item.ParentId) {
    return <Navigate replace to={nav.slideshow(item.ParentId, { id })} />
  }
  return null
}
