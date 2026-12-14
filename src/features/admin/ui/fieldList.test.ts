// The field list's pure reads: a change found by its field's path, the label table, a problem's message and marks, a value read by path.
import { describe, expect, it } from 'vitest'
import { fieldChanged, fieldKey, fieldProblem, labelKeys, valueAt, type Field } from './fieldList'

const FIELDS: Field[] = [
  { path: ['MinResumePct'], kind: 'number', label: 'min_key', min: 0 },
  { path: ['TrickplayOptions', 'EnableHwEncoding'], kind: 'switch', label: 'hw_key' },
]

describe('fieldList', () => {
  it('names a field by the last part of its path, and maps it to its label key', () => {
    expect(fieldKey(FIELDS[1])).toBe('EnableHwEncoding')
    expect(labelKeys(FIELDS)).toEqual({ MinResumePct: 'min_key', EnableHwEncoding: 'hw_key' })
    // a page whose sections share field names keys them by the whole path
    expect(labelKeys(FIELDS, (f) => f.path.join('.'))).toEqual({ MinResumePct: 'min_key', 'TrickplayOptions.EnableHwEncoding': 'hw_key' })
  })

  it('finds a change at the field or below it, never at a neighbour', () => {
    const changes = [{ path: ['TrickplayOptions', 'WidthResolutions', 0], value: 320 }]
    expect(fieldChanged(changes, ['TrickplayOptions', 'WidthResolutions'])).toBe(true)
    expect(fieldChanged(changes, ['TrickplayOptions', 'EnableHwEncoding'])).toBe(false)
    expect(fieldChanged(changes, ['WidthResolutions'])).toBe(false)
  })

  it('shows a problem under its first field and marks every field it names', () => {
    const problems = [{ fields: ['MinResumePct', 'MaxResumePct'], message: 'min must be under max' }]
    expect(fieldProblem(problems, 'MinResumePct')).toEqual({ error: 'min must be under max', invalid: true })
    expect(fieldProblem(problems, 'MaxResumePct')).toEqual({ error: null, invalid: true })
    expect(fieldProblem(problems, 'Interval')).toEqual({ error: null, invalid: false })
  })

  it('reads a value by path, undefined where a part is missing', () => {
    expect(valueAt({ TrickplayOptions: { Interval: 10000 } }, ['TrickplayOptions', 'Interval'])).toBe(10000)
    expect(valueAt({}, ['TrickplayOptions', 'Interval'])).toBeUndefined()
  })
})
