// The settings value check reads PREFERENCE_LIMITS (in the app's first download) instead of the whole catalogue: it must answer exactly as when it read the catalogue.
import { describe, expect, it } from 'vitest'
import { PREFERENCE_DEFAULTS, type PreferenceKey } from '../../stores/preferences.gen'
import { PREFERENCE_META } from '../../stores/preferencesMeta.gen'
import { validPrefValue } from './values'

const META_BY_KEY = new Map(PREFERENCE_META.filter((m) => m.key).map((m) => [m.key as string, m]))
const UNIT_FACTOR: Record<string, number> = { seconds: 1000, hours: 3_600_000 }
const CLOSED = new Set(['preferredAudioLang', 'preferredSubtitleLang', 'searchExcludedTypes', 'userInterfaceLanguage'])

/** The number rule as it read the catalogue before PREFERENCE_LIMITS. */
function catalogueNumberInRange(key: PreferenceKey, v: number): boolean {
  if (v === PREFERENCE_DEFAULTS[key]) return true
  const meta = META_BY_KEY.get(key)
  if (meta?.valueList) return meta.valueList.includes(v)
  if (meta?.min == null || meta.max == null) return Math.abs(v) <= 1e9
  const factor = meta.storedUnit === 'ms' && meta.uiUnit ? (UNIT_FACTOR[meta.uiUnit] ?? 1) : 1
  const ui = v / factor
  return ui >= meta.min && ui <= meta.max
}

/** Values around every limit a key has, plus wrong types. */
function candidates(key: PreferenceKey): unknown[] {
  const meta = META_BY_KEY.get(key)
  const factor = meta?.storedUnit === 'ms' && meta.uiUnit ? (UNIT_FACTOR[meta.uiUnit] ?? 1) : 1
  const nums = [0, 1, -1, 2, 7, 100, 1e9, 1e9 + 1, -1e9 - 1, 0.5, ...(meta?.valueList ?? [])]
  for (const edge of [meta?.min, meta?.max]) if (edge != null) nums.push(edge * factor, edge * factor - 1, edge * factor + 1, edge, edge - 1, edge + 1)
  const options = meta?.options?.map((o) => o.value) ?? []
  return [...nums, ...nums.map((n) => -n), ...options, 'x', '', true, false, null, undefined, {}, [], options, [...options, ...options], options.slice(0, 1), ['x'], [1]]
}

describe('validPrefValue', () => {
  it('answers as the catalogue did for every key and value', () => {
    let checked = 0
    for (const key of Object.keys(PREFERENCE_DEFAULTS) as PreferenceKey[]) {
      const meta = META_BY_KEY.get(key)
      const options = meta?.options?.map((o) => o.value)
      const def = PREFERENCE_DEFAULTS[key] as unknown
      for (const v of candidates(key)) {
        // the parts that did not read the catalogue are the same code either way
        if (CLOSED.has(key) && !options) continue
        let before: boolean
        if (Array.isArray(def)) before = Array.isArray(v) && v.length <= 50 && new Set(v).size === v.length && v.every((x) => !!options && options.includes(x as never))
        else if (typeof def === 'boolean') before = typeof v === 'boolean'
        else if (typeof def === 'number') before = typeof v === 'number' && Number.isInteger(v) && catalogueNumberInRange(key, v)
        else if (typeof def === 'string') before = !!options && options.includes(v as never)
        else before = false
        expect(validPrefValue(key, v), `${key} = ${JSON.stringify(v)}`).toBe(before)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(2000)
  })
})
