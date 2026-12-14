// @vitest-environment jsdom
import type { Api } from '@jellyfin/sdk'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getUser, upsertUser, useSessionStore } from '../../stores/session'
import { setOwnPicture } from './ownPicture'

const upload = vi.fn()
const tag = vi.fn()
vi.mock('../../api/userImage', () => ({
  uploadUserImage: (...a: unknown[]) => upload(...a),
  fetchUserImageTag: (...a: unknown[]) => tag(...a),
  removeUserImage: vi.fn(),
}))

const S = 'a'.repeat(32)
const U = 'b'.repeat(32)
const api = {} as Api

describe('setOwnPicture', () => {
  beforeEach(() => {
    useSessionStore.setState({ servers: {}, users: {}, current: null })
    upsertUser({ id: U, serverId: S, name: 'n', accessToken: 't', primaryImageTag: null, pin: null, requireLogin: false, lastUsed: null })
    upload.mockReset().mockResolvedValue(undefined)
    tag.mockReset()
  })
  it('stores the tag the server reports', async () => {
    tag.mockResolvedValue('abc')
    await setOwnPicture(api, S, U, new Blob(['x']))
    expect(getUser(S, U)?.primaryImageTag).toBe('abc')
  })
  it('still counts as saved when only the tag read fails', async () => {
    tag.mockRejectedValue(new Error('net'))
    await setOwnPicture(api, S, U, new Blob(['x']))
    expect(getUser(S, U)?.primaryImageTag).toMatch(/^local-/)
  })
  it('fails when the upload fails', async () => {
    upload.mockRejectedValue(new Error('403'))
    await expect(setOwnPicture(api, S, U, new Blob(['x']))).rejects.toThrow()
    expect(getUser(S, U)?.primaryImageTag).toBeNull()
  })
})
