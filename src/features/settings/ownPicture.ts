// The person's own picture, end to end: send or remove it on the server, then tell this browser's saved user and open session the new tag.
import type { Api } from '@jellyfin/sdk'
import { applyNewPicture } from '../../api/account'
import { fetchUserImageTag, removeUserImage, renewUserImage, uploadUserImage } from '../../api/userImage'

export async function setOwnPicture(api: Api, serverId: string, userId: string, image: Blob): Promise<void> {
  await uploadUserImage(api, userId, image)
  // The upload is done: a failed read of the new tag must not look like a failed save. Any tag shows the picture and busts the cache; the next sign-in brings the real one.
  const tag = await fetchUserImageTag(api, userId).catch(() => null)
  applyNewPicture(serverId, userId, tag ?? `local-${Date.now()}`)
}

export async function removeOwnPicture(api: Api, serverId: string, userId: string): Promise<void> {
  await removeUserImage(api, userId)
  applyNewPicture(serverId, userId, null)
}

/** After a rename: moves the picture's file under the new name (see renewUserImage). Never fails: the rename stands, nothing is shown. */
export async function keepPictureAfterRename(api: Api, serverId: string, userId: string): Promise<void> {
  try {
    await renewUserImage(api, userId)
    applyNewPicture(serverId, userId, await fetchUserImageTag(api, userId))
  } catch {
    // the picture stays as it was
  }
}
