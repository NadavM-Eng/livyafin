// Tests for the one "when" of the admin lists.
import { describe, expect, it } from 'vitest'
import { adminWhen, dayLabel } from './adminWhen'

const now = new Date(2026, 11, 8, 15, 0).getTime()

describe('adminWhen', () => {
  it('counts minutes and hours under a day', () => {
    expect(adminWhen(now - 20_000, now, 'en')).toBe('Now')
    expect(adminWhen(now - 5 * 60_000, now, 'en')).toBe('5 minutes ago')
    expect(adminWhen(now - 3 * 3_600_000, now, 'en')).toBe('3 hours ago')
  })
  it('says Yesterday and days ago up to a week, then the date, the year only for another year', () => {
    expect(adminWhen(new Date(2026, 11, 7, 9, 0).getTime(), now, 'en')).toBe('Yesterday')
    expect(adminWhen(new Date(2026, 11, 6, 9, 0).getTime(), now, 'en')).toBe('2 days ago')
    expect(adminWhen(new Date(2026, 11, 1, 9, 0).getTime(), now, 'en')).toBe('7 days ago')
    expect(adminWhen(new Date(2026, 10, 30, 9, 0).getTime(), now, 'en')).toBe('Nov 30')
    expect(adminWhen(new Date(2025, 10, 21, 9, 0).getTime(), now, 'en')).toBe('Nov 21, 2025')
  })
  it('stays lower case in the middle of a sentence', () => {
    expect(adminWhen(new Date(2026, 11, 7, 9, 0).getTime(), now, 'en', true)).toBe('yesterday')
  })
  it('labels a date column by day', () => {
    expect(dayLabel(new Date(2026, 11, 8, 1, 0).getTime(), now, 'en')).toBe('Today')
    expect(dayLabel(new Date(2026, 11, 7, 23, 0).getTime(), now, 'en')).toBe('Yesterday')
    expect(dayLabel(new Date(2026, 11, 6, 9, 0).getTime(), now, 'en')).toBe('Dec 6')
  })
  it('says yesterday for the past day in English and Hebrew (the shared dayWord counts the future as positive)', () => {
    expect(dayLabel(new Date(2026, 11, 7, 23, 0).getTime(), now, 'he')).toBe('אתמול')
    expect(dayLabel(new Date(2026, 11, 8, 1, 0).getTime(), now, 'he')).toBe('היום')
  })
  it('has a dash for an unknown time', () => {
    expect(adminWhen(0, now, 'en')).toBe('–')
    expect(adminWhen(Number.NaN, now, 'en')).toBe('–')
  })
})
