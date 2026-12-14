import { afterEach, describe, expect, it } from 'vitest'
import { setAppConfig } from '../config'
import { anySignal, buildSeerrUrl, seerrProxyPath } from './client'

afterEach(() => setAppConfig({}))

describe('seerr client', () => {
  it('combines abort signals without AbortSignal.any (Safari before 17.4)', () => {
    const native = AbortSignal.any
    try {
      ;(AbortSignal as { any?: unknown }).any = undefined
      const a = new AbortController()
      const b = new AbortController()
      expect(anySignal([])).toBeUndefined()
      expect(anySignal([a.signal])).toBe(a.signal)
      const both = anySignal([a.signal, b.signal])!
      expect(both.aborted).toBe(false)
      b.abort(new Error('second'))
      expect(both.aborted).toBe(true)
      expect((both.reason as Error).message).toBe('second')
      expect(anySignal([a.signal, b.signal])!.aborted).toBe(true)
    } finally {
      AbortSignal.any = native
    }
  })

  it('takes the picture proxy from config.json, same-origin only', () => {
    setAppConfig({ seerrProxyPath: '/seerr/' })
    expect(seerrProxyPath()).toBe('/seerr')
    setAppConfig({ seerrProxyPath: 'https://seerr.example' })
    expect(seerrProxyPath()).toBeNull()
    setAppConfig({ seerrProxyPath: '//evil.example' })
    expect(seerrProxyPath()).toBeNull()
  })

  it('has no Seerr without Request content on our server: no sign-in or proxy to fall back to', () => {
    setAppConfig({ seerrProxyPath: '/seerr-proxy' })
    expect(() => buildSeerrUrl('/auth/me')).toThrow('not available')
  })
})
