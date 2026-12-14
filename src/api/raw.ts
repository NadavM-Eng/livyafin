// Raw HTTP calls on the session's axios instance, for the operations the SDK cannot send (admin probe T2, section 3; plugin endpoints); the token stays on the Jellyfin server.
import type { Api } from '@jellyfin/sdk'
import type { AxiosResponse } from 'axios'
import { fileToBase64 } from '../lib/fileToBase64'

export interface RawRequest {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE'
  /** Path below the server address, with a leading slash. */
  url: string
  params?: Record<string, string | number | boolean | undefined>
  data?: unknown
  contentType?: string
  /** `text` keeps the answer as text (a log file is never parsed as JSON); `blob` for a download. */
  responseType?: 'text' | 'blob'
  signal?: AbortSignal
}

/** One authorized request. Jellyfin allows any origin, so the token travels in the Authorization header, never in the URL. */
export function rawRequest<T = unknown>(api: Api, req: RawRequest): Promise<AxiosResponse<T>> {
  return api.axiosInstance.request<T>({
    baseURL: api.basePath,
    // a URL is always below the server: an absolute or "//" one would send the token to another host
    allowAbsoluteUrls: false,
    method: req.method,
    url: req.url,
    params: req.params,
    data: req.data,
    headers: {
      Authorization: api.authorizationHeader,
      ...(req.contentType ? { 'Content-Type': req.contentType } : {}),
    },
    // The body is sent as given (base64 text stays text).
    transformRequest: req.contentType && req.contentType !== 'application/json' ? [(d: unknown) => d] : undefined,
    responseType: req.responseType,
    transformResponse: req.responseType === 'text' ? [(d: unknown) => d] : undefined,
    signal: req.signal,
  })
}

/**
 * `POST` an image to a path below the server, as Jellyfin's image uploads want it: base64 text with the image's content
 * type (the SDK sends a File, which gives a 500). Jellyfin refuses a type that is not an image, so none is checked here.
 */
export async function postImage(api: Api, url: string, image: Blob, params?: RawRequest['params']): Promise<void> {
  await rawRequest(api, { method: 'POST', url, params, data: await fileToBase64(image), contentType: image.type || 'image/png' })
}
