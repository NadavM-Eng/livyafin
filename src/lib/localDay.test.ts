import { describe, expect, it } from 'vitest'
import { addDays, addMonths, dayKey, startOfDay } from './localDay'

describe('local-day helpers', () => {
  it('keys, midnight and steps follow the calendar, not 24-hour blocks', () => {
    const d = new Date(2026, 0, 31, 15, 30)
    expect(dayKey(d)).toBe('2026-01-31')
    expect(startOfDay(d).getTime()).toBe(new Date(2026, 0, 31).getTime())
    expect(dayKey(addDays(d, 1))).toBe('2026-02-01')
    expect(dayKey(addDays(d, -31))).toBe('2025-12-31')
    expect(dayKey(addMonths(d, 1))).toBe('2026-02-01')
  })
})
