// Tests that a raw request keeps the token on the Jellyfin server (base path, Authorization header, no absolute URLs), and that an image goes up as base64 text with its type.
// @vitest-environment jsdom
import type { Api } from '@jellyfin/sdk'
import { describe, expect, it, vi } from 'vitest'
import { postImage, rawRequest } from './raw'

describe('rawRequest', () => {
  it('sends below the server with the token in the header and refuses absolute URLs', async () => {
    const request = vi.fn().mockResolvedValue({ data: null })
    const api = { basePath: 'http://jf.test', authorizationHeader: 'MediaBrowser Token="t"', axiosInstance: { request } } as unknown as Api
    await rawRequest(api, { method: 'GET', url: '/Plugins' })
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ baseURL: 'http://jf.test', url: '/Plugins', allowAbsoluteUrls: false, headers: { Authorization: 'MediaBrowser Token="t"' } }),
    )
  })
})

describe('postImage', () => {
  it('sends base64 text with the image type through the raw request, and PNG when the type is unknown', async () => {
    const request = vi.fn().mockResolvedValue({ data: null })
    const api = { basePath: 'http://jf.test', authorizationHeader: 'MediaBrowser Token="t"', axiosInstance: { request } } as unknown as Api
    await postImage(api, '/UserImage', new Blob(['hi'], { type: 'image/jpeg' }), { userId: 'u1' })
    await postImage(api, '/Branding/Splashscreen', new Blob(['hi']))
    const [jpeg, unknown] = request.mock.calls.map(([config]) => config)
    expect(jpeg).toMatchObject({ method: 'POST', url: '/UserImage', params: { userId: 'u1' }, data: 'aGk=', allowAbsoluteUrls: false, headers: { Authorization: 'MediaBrowser Token="t"', 'Content-Type': 'image/jpeg' } })
    expect(jpeg.transformRequest[0]('aGk=')).toBe('aGk=')
    expect(unknown.headers['Content-Type']).toBe('image/png')
  })
})
