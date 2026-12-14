// How far a play position is into its runtime, from Jellyfin ticks (100 ns units).

/** Percent of a play position within a runtime, clamped to 0..100; 0 when the runtime is unknown. */
export function percentOf(positionTicks: number | null | undefined, runtimeTicks: number | null | undefined): number {
  if (!runtimeTicks || runtimeTicks <= 0 || !positionTicks) return 0
  return Math.min(100, Math.max(0, (positionTicks / runtimeTicks) * 100))
}
