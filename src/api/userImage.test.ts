// Tests that removing a user's picture sends the request the SDK's ImageApi sent: DELETE /UserImage?userId= with the token in the header.
import { Jellyfin } from '@jellyfin/sdk'
import { getImageApi } from '@jellyfin/sdk/lib/utils/api/image-api'
import axios, { type InternalAxiosRequestConfig } from 'axios'
import { describe, expect, it } from 'vitest'
import { removeUserImage } from './userImage'

describe('removeUserImage', () => {
  it('sends the same method, address and token as the SDK call it replaced', async () => {
    const sent: InternalAxiosRequestConfig[] = []
    const http = axios.create({
      adapter: async (config) => {
        sent.push(config)
        return { data: '', status: 204, statusText: 'No Content', headers: {}, config }
      },
    })
    const jellyfin = new Jellyfin({ clientInfo: { name: 'test', version: '1' }, deviceInfo: { name: 'test', id: 'device' } })
    const api = jellyfin.createApi('http://jf.test/base', 'token', http)
    await getImageApi(api).deleteUserImage({ userId: 'u1' })
    await removeUserImage(api, 'u1')
    const [sdk, ours] = sent
    expect(ours.method).toBe(sdk.method)
    expect(http.getUri(ours)).toBe(http.getUri(sdk))
    expect(http.getUri(ours)).toBe('http://jf.test/base/UserImage?userId=u1')
    expect(ours.headers.get('Authorization')).toBe(sdk.headers.get('Authorization'))
  })
})
