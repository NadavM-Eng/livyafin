// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { swallowNextClick } from './swallowNextClick'

const click = () => document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
const press = () => document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }))
afterEach(() => vi.useRealTimers())

describe('swallowNextClick', () => {
  it('swallows one click; a new press or the time limit forgets it', () => {
    swallowNextClick()
    expect(click()).toBe(false)
    expect(click()).toBe(true)

    swallowNextClick()
    press()
    expect(click()).toBe(true)

    vi.useFakeTimers()
    swallowNextClick(500)
    vi.advanceTimersByTime(499)
    swallowNextClick(500)
    vi.advanceTimersByTime(500)
    expect(click()).toBe(true)
  })
})
