// The admin panel's calls the SDK sends wrongly, through the shared raw request (src/api/raw.ts).
import type { Api } from '@jellyfin/sdk'
import { postImage, rawRequest } from '../../../api/raw'

/** `POST /Plugins/{id}/Configuration`: the SDK method has no body parameter, so it would send an empty body. */
export async function updatePluginConfiguration(api: Api, pluginId: string, config: object): Promise<void> {
  await rawRequest(api, {
    method: 'POST',
    url: `/Plugins/${encodeURIComponent(pluginId)}/Configuration`,
    data: config,
    contentType: 'application/json',
  })
}

/** `POST /Branding/Splashscreen`. */
export async function uploadSplashscreen(api: Api, image: Blob): Promise<void> {
  await postImage(api, '/Branding/Splashscreen', image)
}
