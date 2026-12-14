// Small pure helpers of the Overview's charts and Now playing rows: the donut's ring segments, the date axis, weekday names, a stream's kind, the compact order.
import type { NowPlayingRow } from '../api/nowPlaying'

/** The donut's slices: path data for one ring segment from `a0` to `a1` (radians, 0 = top, clockwise). */
export function ringSegment(cx: number, cy: number, r: number, thickness: number, a0: number, a1: number): string {
  const p = (a: number, rr: number) => `${(cx + rr * Math.sin(a)).toFixed(2)} ${(cy - rr * Math.cos(a)).toFixed(2)}`
  const big = a1 - a0 > Math.PI ? 1 : 0
  const ri = r - thickness
  return `M${p(a0, r)} A${r} ${r} 0 ${big} 1 ${p(a1, r)} L${p(a1, ri)} A${ri} ${ri} 0 ${big} 0 ${p(a0, ri)} Z`
}

/** Indexes of the dates under the axis: first, up to three between, last; `maxLabels` as many as fit the width. */
export function axisDays(n: number, maxLabels = 5): number[] {
  if (n <= 1) return [0]
  const steps = Math.max(1, Math.min(4, n - 1, maxLabels - 1))
  return [...new Set(Array.from({ length: steps + 1 }, (_, i) => Math.round((i * (n - 1)) / steps)))]
}

export function weekdayNames(locale: string, style: 'short' | 'long' = 'short'): string[] {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: style, timeZone: 'UTC' })
  // 2024-01-01 was a Monday
  return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(Date.UTC(2024, 0, 1 + i))))
}

export type StreamKind = 'transcode' | 'direct' | 'paused'

export function streamKind(row: NowPlayingRow): StreamKind {
  if (row.isPaused) return 'paused'
  return row.playMethod === 'Transcode' ? 'transcode' : 'direct'
}

/** Transcoding first (they cost the server), paused last, otherwise the server's order. */
export function compactOrder(rows: readonly NowPlayingRow[]): NowPlayingRow[] {
  const rank: Record<StreamKind, number> = { transcode: 0, direct: 1, paused: 2 }
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => rank[streamKind(a.row)] - rank[streamKind(b.row)] || a.i - b.i)
    .map((x) => x.row)
}
