import { describe, expect, it } from 'vitest'
import { capitalize, dayWord, relativeTime } from './relativeTime'

const MIN = 60_000
const HOUR = 60 * MIN

describe('relativeTime', () => {
  it('says the largest unit the count fills, in the past or the future', () => {
    expect(relativeTime(-5 * MIN, 'en')).toBe('5 minutes ago')
    expect(relativeTime(3 * HOUR, 'en')).toBe('in 3 hours')
    expect(relativeTime(30 * HOUR, 'en')).toBe('tomorrow')
    expect(relativeTime(30 * HOUR, 'en', { numeric: 'always' })).toBe('in 1 day')
    expect(relativeTime(-2 * MIN, 'he')).toBe('לפני 2 דקות')
  })

  it('moves up a unit when the rounded count fills it, and rounds as asked', () => {
    expect(relativeTime(59.6 * MIN, 'en')).toBe('in 1 hour')
    expect(relativeTime(89 * MIN, 'en', { round: Math.floor })).toBe('in 1 hour')
    expect(relativeTime(61 * MIN, 'en', { round: Math.ceil })).toBe('in 2 hours')
    expect(relativeTime(59 * MIN + 1, 'en', { round: Math.ceil })).toBe('in 1 hour')
    expect(relativeTime(30 * HOUR, 'en', { units: ['hour', 'minute'] })).toBe('in 30 hours')
  })

  it('"now" closer than nowUnder; under one unit with floor, "this minute"', () => {
    expect(relativeTime(-30_000, 'en', { nowUnder: 45_000 })).toBe('now')
    expect(relativeTime(-30_000, 'en', { round: Math.floor })).toBe('this minute')
  })
})

describe('dayWord', () => {
  it('says Yesterday / Today / Tomorrow with a capital in English, and Hebrew as it is', () => {
    expect([-1, 0, 1].map((d) => dayWord(d, 'en'))).toEqual(['Yesterday', 'Today', 'Tomorrow'])
    expect([-1, 0, 1].map((d) => dayWord(d, 'he'))).toEqual(['אתמול', 'היום', 'מחר'])
    expect(capitalize('', 'en')).toBe('')
  })
})
