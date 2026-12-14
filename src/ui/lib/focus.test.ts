// isTextEntry: which focused elements take the keys as typing, so the app's own key handlers stay out of the way.
// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { isTextEntry } from './focus'

const input = (type: string) => Object.assign(document.createElement('input'), { type })

describe('isTextEntry', () => {
  it.each(['text', 'search', 'password', 'email', 'number'])('an <input type="%s"> takes text', (type) => {
    expect(isTextEntry(input(type))).toBe(true)
  })

  it('a textarea, a select and a contenteditable element take text', () => {
    expect(isTextEntry(document.createElement('textarea'))).toBe(true)
    expect(isTextEntry(document.createElement('select'))).toBe(true)
    const editable = document.createElement('div')
    // jsdom has no isContentEditable; a browser sets it for contenteditable and its descendants
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    expect(isTextEntry(editable)).toBe(true)
  })

  it.each(['button', 'checkbox', 'radio', 'range', 'submit', 'reset', 'image', 'color', 'file'])(
    'an <input type="%s"> does not',
    (type) => {
      expect(isTextEntry(input(type))).toBe(false)
    },
  )

  it('a plain element, null and the window do not', () => {
    expect(isTextEntry(document.createElement('div'))).toBe(false)
    expect(isTextEntry(null)).toBe(false)
    expect(isTextEntry(window)).toBe(false)
  })
})
