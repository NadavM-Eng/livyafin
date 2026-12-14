// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { toggleDocumentFullscreen, useDocumentFullscreen } from './documentFullscreen'

let current: Element | null = null
Object.defineProperty(document, 'fullscreenElement', { configurable: true, get: () => current })
const change = (el: Element | null) => {
  current = el
  document.dispatchEvent(new Event('fullscreenchange'))
}
const exit = vi.fn(async () => change(null))
const request = vi.fn(async () => change(document.documentElement))
document.exitFullscreen = exit
document.documentElement.requestFullscreen = request

afterEach(() => {
  current = null
  vi.clearAllMocks()
})

describe('document fullscreen', () => {
  it('follows fullscreenchange, toggles both ways, and leaves fullscreen when the screen closes', async () => {
    const { result, unmount } = renderHook(() => useDocumentFullscreen())
    expect(result.current).toBe(false)
    await act(async () => expect(await toggleDocumentFullscreen()).toBe(true))
    expect(request).toHaveBeenCalledWith({ navigationUI: 'hide' })
    expect(result.current).toBe(true)
    await act(async () => expect(await toggleDocumentFullscreen()).toBe(false))
    expect(result.current).toBe(false)
    await act(async () => void (await toggleDocumentFullscreen()))
    unmount()
    expect(exit).toHaveBeenCalledTimes(2)
  })
})
