// isPlayKey: the media Play keys always count; Space counts only where the caller allows it, and never with Ctrl, Alt or Meta.
import { describe, expect, it } from 'vitest'
import { isPlayKey } from './itemKinds'

const key = (k: string, mods: { ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean } = {}) => ({
  key: k,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
})

describe('isPlayKey', () => {
  it.each([
    // event, with space allowed, without
    ['MediaPlayPause', key('MediaPlayPause'), true, true],
    ['MediaPlay', key('MediaPlay'), true, true],
    ['MediaPause', key('MediaPause'), false, false],
    ['Space', key(' '), true, false],
    ['Ctrl+Space', key(' ', { ctrlKey: true }), false, false],
    ['Alt+Space', key(' ', { altKey: true }), false, false],
    ['Meta+Space', key(' ', { metaKey: true }), false, false],
    ['Enter', key('Enter'), false, false],
  ])('%s', (_name, e, withSpace, withoutSpace) => {
    expect(isPlayKey(e, true)).toBe(withSpace)
    expect(isPlayKey(e, false)).toBe(withoutSpace)
  })
})
