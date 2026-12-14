// A user's own picture on the server: upload (the same call the admin panel makes) and remove.
import type { Api } from '@jellyfin/sdk'
import { getUserApi } from '@jellyfin/sdk/lib/utils/api/user-api'
import { squareJpeg } from '../lib/pictureCanvas'
import { postImage, rawRequest } from './raw'

/** `POST /UserImage?userId=`. */
export async function uploadUserImage(api: Api, userId: string, image: Blob): Promise<void> {
  await postImage(api, '/UserImage', image, { userId })
}

/** `DELETE /UserImage?userId=`, sent by hand: the SDK's ImageApi would bring a 51 KB chunk into Settings for this one call. */
export async function removeUserImage(api: Api, userId: string): Promise<void> {
  await rawRequest(api, { method: 'DELETE', url: '/UserImage', params: { userId } })
}

/** The picture's tag as the server has it now (null: none). */
export async function fetchUserImageTag(api: Api, userId: string): Promise<string | null> {
  return (await getUserApi(api).getUserById({ userId })).data.PrimaryImageTag ?? null
}

/**
 * Jellyfin keeps a picture in a file named after the user's name at the time and does not move it on a rename, so whoever
 * takes the old name could overwrite or delete it. Reads the picture, redraws its centre square as our JPEG and uploads it
 * again, which writes the file under the current name. Throws on any failure: callers ignore it, the rename stands.
 */
export async function renewUserImage(api: Api, userId: string): Promise<void> {
  const res = await rawRequest<Blob>(api, { method: 'GET', url: '/UserImage', params: { userId }, responseType: 'blob' })
  const url = URL.createObjectURL(res.data)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const side = Math.min(img.naturalWidth, img.naturalHeight)
    if (!side) return
    const jpeg = await squareJpeg(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side)
    if (jpeg) await uploadUserImage(api, userId, jpeg)
  } finally {
    URL.revokeObjectURL(url)
  }
}
