// The two character sets the server judges text by: control (queries, folders, Jellyfin names) and hidden (anything an administrator reads).
import { describe, expect, it } from 'vitest'
import { hasControlChars, hasHiddenChars, isHidden } from './text.ts'

describe('hasControlChars', () => {
  it('finds C0 and DEL, nothing else', () => {
    for (const v of ['a\u0000', 'a\tb', '\u001f', 'x\u007f']) expect(hasControlChars(v), JSON.stringify(v)).toBe(true)
    for (const v of ['plain', 'שלום', 'é ! %', '\u0080', '\u200b', '😀']) expect(hasControlChars(v), JSON.stringify(v)).toBe(false)
  })
})

describe('hasHiddenChars', () => {
  it('finds controls, C1, zero-width and direction marks, the Arabic letter mark and the BOM', () => {
    const hidden = ['\u0009', '\u007f', '\u0085', '\u009f', '\u061c', '\u200b', '\u200d', '\u200e', '\u200f', '\u202a', '\u202e', '\u2060', '\u2066', '\u2069', '\ufeff']
    for (const v of hidden) expect(hasHiddenChars(`a${v}b`), v.codePointAt(0)!.toString(16)).toBe(true)
  })

  it('lets ordinary text through: Hebrew, Arabic, accents, emoji, spaces', () => {
    for (const v of ['Film night', 'ערב סרטים', 'ليلة', 'Café', '😀 👍', 'a b']) expect(hasHiddenChars(v), v).toBe(false)
  })

  it('ends where its ranges end', () => {
    expect([0xa0, 0x200a, 0x2010, 0x2029, 0x202f, 0x205f, 0x206a].map(isHidden)).toEqual([false, false, false, false, false, false, false])
  })
})
