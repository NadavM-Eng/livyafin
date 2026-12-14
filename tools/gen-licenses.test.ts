import { describe, expect, it } from 'vitest'
import { authorName, splitTexts, type LicenseEntry } from './gen-licenses.ts'

describe('authorName', () => {
  it('drops the e-mail and URL of an npm person string', () => {
    expect(authorName('Yusuke Wada <yusuke@example.com> (https://github.com/yusukebe)')).toBe('Yusuke Wada')
    expect(authorName('Josh Junon (https://github.com/qix-)')).toBe('Josh Junon')
    expect(authorName({ name: 'Fonticons, Inc.' })).toBe('Fonticons, Inc.')
  })

  it('returns null when only contact details are given', () => {
    expect(authorName('<someone@example.com>')).toBeNull()
    expect(authorName(undefined)).toBeNull()
  })
})

describe('splitTexts', () => {
  it('keeps each text once and every entry pointing at its own', () => {
    const entry = (name: string, text: string | null): LicenseEntry => ({ name, version: '1', license: 'MIT', url: null, author: null, text })
    const entries = [entry('a', 'MIT text'), entry('b', null), entry('c', 'Apache text'), entry('d', 'MIT text')]
    const { list, texts } = splitTexts(entries)
    expect(texts).toEqual(['MIT text', 'Apache text'])
    expect(list.map((e) => (e.textId == null ? null : texts[e.textId]))).toEqual(entries.map((e) => e.text))
    expect(list[1]).toEqual({ name: 'b', version: '1', license: 'MIT', url: null, author: null, textId: null })
  })
})
