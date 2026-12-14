// The position rules and the Stopped report for leaving a stream, as tables.
import { describe, expect, it } from 'vitest'
import { endPositionMs, leaveReport, playerPositionMs, type Clock, type LeaveCause } from './leave'

const clock = (c: Partial<Clock> = {}): Clock => ({ pendingStartMs: null, currentTimeS: 100, durationS: 1432, itemDurationMs: 1_400_000, ...c })

describe('playerPositionMs', () => {
  it.each([
    ['the element', clock(), 100_000],
    ['the pending start while loading (the element reads 0)', clock({ pendingStartMs: 600_000, currentTimeS: 0 }), 600_000],
    ['the pending start even at 0', clock({ pendingStartMs: 0 }), 0],
    ['0 for NaN', clock({ currentTimeS: NaN }), 0],
    ['never below 0', clock({ currentTimeS: -1 }), 0],
  ])('%s', (_, c, ms) => expect(playerPositionMs(c)).toBe(ms))
})

describe('endPositionMs', () => {
  it.each([
    ['the element duration', clock(), 1_432_000],
    ['the runtime for a live stream (Infinity)', clock({ durationS: Infinity }), 1_400_000],
    ['the runtime before metadata (NaN)', clock({ durationS: NaN }), 1_400_000],
    ['0 when neither is known', clock({ durationS: Infinity, itemDurationMs: 0 }), 0],
  ])('%s', (_, c, ms) => expect(endPositionMs(c)).toBe(ms))
})

describe('leaveReport', () => {
  it.each<[LeaveCause, Clock, { positionMs: number; failed: boolean; closeLiveStream: boolean }]>([
    ['stop', clock(), { positionMs: 100_000, failed: false, closeLiveStream: true }],
    ['move', clock(), { positionMs: 100_000, failed: false, closeLiveStream: true }],
    ['restart', clock(), { positionMs: 100_000, failed: false, closeLiveStream: false }],
    ['failed', clock(), { positionMs: 100_000, failed: true, closeLiveStream: true }],
    ['next-up', clock(), { positionMs: 1_432_000, failed: false, closeLiveStream: true }],
    ['next-up', clock({ durationS: Infinity, itemDurationMs: 0 }), { positionMs: 100_000, failed: false, closeLiveStream: true }],
    ['stop', clock({ pendingStartMs: 600_000, currentTimeS: 0 }), { positionMs: 600_000, failed: false, closeLiveStream: true }],
  ])('%s', (cause, c, want) => expect(leaveReport({ cause, clock: c })).toEqual(want))
})
