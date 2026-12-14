// Counts for tiles and bar ends: grouped below 10,000, compact above (18.5K), in the page's language.

/** A count for a tile or a bar end: grouped below 10,000, compact above (18.5K), in the page's language. */
export function shortNumber(n: number, locale?: string): string {
  if (Math.abs(n) < 10_000) return new Intl.NumberFormat(locale).format(n)
  return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}
