// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { sessionTable } from './sessionTable'

function setHidden(hidden: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden })
  document.dispatchEvent(new Event('visibilitychange'))
}

afterEach(() => {
  Reflect.deleteProperty(document, 'hidden')
  vi.restoreAllMocks()
  sessionStorage.clear()
})

describe('sessionTable', () => {
  it('changes in memory and is stored only when the page is hidden or left, for the next load of the tab', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem')
    const table = sessionTable<number>('test.table.a', 10)
    table.set('x', 1)
    table.set('y', 2)
    expect(table.get('x')).toBe(1)
    expect(setItem).not.toHaveBeenCalled()
    setHidden(true)
    expect(setItem).toHaveBeenCalledTimes(1)
    // nothing changed since: hidden again writes nothing
    setHidden(false)
    setHidden(true)
    expect(setItem).toHaveBeenCalledTimes(1)
    table.set('x', 3)
    window.dispatchEvent(new Event('pagehide'))
    expect(setItem).toHaveBeenCalledTimes(2)
    // a reload: a new table reads the stored copy
    const reloaded = sessionTable<number>('test.table.a', 10)
    expect([reloaded.get('x'), reloaded.get('y')]).toEqual([3, 2])
  })

  it('keeps the newest rows, a row written again counting as new', () => {
    const table = sessionTable<number>('test.table.b', 2)
    table.set('a', 1)
    table.set('b', 2)
    table.set('a', 3)
    table.set('c', 4)
    expect([table.get('a'), table.get('b'), table.get('c')]).toEqual([3, undefined, 4])
  })
})
