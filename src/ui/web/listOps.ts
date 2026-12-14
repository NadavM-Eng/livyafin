// Pure list helper of the form kit: toggling a value in a list of ticked values.

/** The values with `value` added when `on`, removed otherwise (order kept, no duplicates). */
export function toggleValue<T>(values: readonly T[], value: T, on: boolean): T[] {
  const without = values.filter((v) => v !== value)
  return on ? [...without, value] : without
}
