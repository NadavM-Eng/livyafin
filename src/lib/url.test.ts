import type { SetURLSearchParams } from 'react-router'
import { describe, expect, it, vi } from 'vitest'
import { hostOf, setParam } from './url'

describe('hostOf', () => {
  it('returns host and port, or the text when it is not a URL', () => {
    expect(hostOf('https://www.youtube.com/watch?v=1')).toBe('www.youtube.com')
    expect(hostOf('http://localhost:8096/web')).toBe('localhost:8096')
    expect(hostOf('not a url')).toBe('not a url')
  })
})

describe('setParam', () => {
  const run = (key: string, value: string | null, opts?: { preventScrollReset: boolean }) => {
    const setParams = vi.fn<SetURLSearchParams>()
    setParam(setParams, key, value, opts)
    const [update, options] = setParams.mock.calls[0]
    const next = typeof update === 'function' ? update(new URLSearchParams('q=old&tab=x')) : update
    return { query: new URLSearchParams(next as URLSearchParams).toString(), options }
  }

  it('sets or deletes one key, keeps the others, and always replaces the history entry', () => {
    expect(run('q', 'new')).toEqual({ query: 'q=new&tab=x', options: { replace: true } })
    expect(run('q', '')).toEqual({ query: 'tab=x', options: { replace: true } })
    expect(run('tab', null, { preventScrollReset: true })).toEqual({ query: 'q=old', options: { preventScrollReset: true, replace: true } })
  })
})
