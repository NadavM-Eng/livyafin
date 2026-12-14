// Where a title's menu opens (owner, d14): dropped from the "more" button or the focused card on a PC, at the pointer for a right-click, centered after a finger.
// @vitest-environment jsdom
import type { BaseItemDto } from '@jellyfin/sdk/lib/generated-client/models'
import { act, renderHook } from '@testing-library/react'
import type { MouseEvent } from 'react'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '../../i18n'
import { installInputModality, resetInputModalityForTests } from '../../ui/lib/inputModality'
import { useMenuAnchor } from './useMenuAnchor'

const item: BaseItemDto = { Id: 'a1', Name: 'Film' }

/** An element at a known place (jsdom lays nothing out). */
function placed(left: number, top: number, size: number): HTMLElement {
  const el = document.createElement('button')
  document.body.append(el)
  el.getBoundingClientRect = () => ({ left, top, right: left + size, bottom: top + size, width: size, height: size, x: left, y: top, toJSON: () => null })
  return el
}

/** The last input the app saw: a press of this pointer type, or a key. */
function press(el: Element, how: 'mouse' | 'touch' | 'keyboard') {
  if (how === 'keyboard') el.dispatchEvent(new KeyboardEvent('keydown', { key: 'ContextMenu', bubbles: true }))
  else el.dispatchEvent(Object.assign(new Event('pointerdown', { bubbles: true }), { pointerType: how, screenX: 0, screenY: 0 }))
}

const contextMenu = (target: HTMLElement, x: number, y: number) =>
  ({ nativeEvent: new globalThis.MouseEvent('contextmenu', { clientX: x, clientY: y }), currentTarget: target, preventDefault: () => {} }) as unknown as MouseEvent<HTMLElement>

beforeAll(async () => {
  await initI18n('en')
  installInputModality()
})
afterEach(() => {
  resetInputModalityForTests()
  document.body.innerHTML = ''
})

describe('a title menu on a PC and on a phone', () => {
  const setup = () => renderHook(() => useMenuAnchor({}, {}))

  it('the "more" button drops it from the button, as it was when pressed', () => {
    const { result } = setup()
    const more = placed(100, 200, 28)
    press(more, 'mouse')
    act(() => result.current.cardActions(item).onMore!(more))
    expect(result.current.state?.point).toEqual({ left: 100, right: 128, top: 200, bottom: 228 })
  })

  it('a right-click opens it at the pointer; the Menu key drops it from the focused card', () => {
    const { result } = setup()
    const card = placed(40, 60, 150)
    press(card, 'mouse')
    act(() => result.current.cardActions(item).onContextMenu!(contextMenu(card, 77, 88)))
    expect(result.current.state?.point).toEqual({ x: 77, y: 88 })
    press(card, 'keyboard')
    act(() => result.current.cardActions(item).onContextMenu!(contextMenu(card, 0, 0)))
    expect(result.current.state?.point).toEqual({ left: 40, right: 190, top: 60, bottom: 210 })
  })

  it('after a finger, "more" and a long press open the centered list', () => {
    const { result } = setup()
    const more = placed(100, 200, 28)
    press(more, 'touch')
    act(() => result.current.cardActions(item).onMore!(more))
    expect(result.current.state?.point).toBeNull()
    act(() => result.current.cardActions(item).onContextMenu!(contextMenu(more, 5, 5)))
    expect(result.current.state?.point).toBeNull()
  })
})
