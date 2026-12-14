// The shared account calls refuse an empty password before Jellyfin is asked (only the named removal sends ResetPassword), and only a 404 or 400 on delete counts as "already gone" (security review 24, row 26).
import type { Api } from '@jellyfin/sdk'
import { describe, expect, it, vi } from 'vitest'
import { makeJellyfinAccounts, oneTimePassword } from './accounts'

const fakeApi = (respond: (config: { method?: string; url?: string; data?: unknown }) => unknown) => {
  const request = vi.fn(async (config: { method?: string; url?: string; data?: unknown }) => ({ data: respond(config), status: 200 }))
  const api = { configuration: { basePath: 'http://jf.test' }, axiosInstance: { request, defaults: {} }, basePath: 'http://jf.test' } as unknown as Api
  return { api, request }
}

const status = (n: number) => Object.assign(new Error(`status ${n}`), { response: { status: n } })

describe('makeJellyfinAccounts', () => {
  it('never turns an empty password into a removal: setPassword and create refuse it, removePassword is its own call', async () => {
    const { api, request } = fakeApi(() => null)
    const jf = makeJellyfinAccounts(api)
    await expect(jf.setPassword('u1', '')).rejects.toThrow()
    await expect(jf.create('Dana', '')).rejects.toThrow()
    expect(request).not.toHaveBeenCalled()
    await jf.setPassword('u1', 'secret')
    await jf.removePassword('u1')
    const bodies = request.mock.calls.map(([c]) => JSON.parse(String(c.data)))
    expect(bodies).toEqual([{ NewPw: 'secret' }, { ResetPassword: true }])
  })

  it('reports an account as gone only for 404 and 400; any other failure is not a removal', async () => {
    for (const [code, expected] of [
      [404, 'gone'],
      [400, 'gone'],
    ] as const) {
      const { api } = fakeApi(() => {
        throw status(code)
      })
      await expect(makeJellyfinAccounts(api).remove('u1')).resolves.toBe(expected)
    }
    const { api } = fakeApi(() => {
      throw status(500)
    })
    await expect(makeJellyfinAccounts(api).remove('u1')).rejects.toThrow()
  })

  it('makes 32-character base64url passwords, never the same twice', () => {
    const a = oneTimePassword()
    expect(a).toMatch(/^[A-Za-z0-9_-]{32}$/)
    expect(oneTimePassword()).not.toBe(a)
  })
})
