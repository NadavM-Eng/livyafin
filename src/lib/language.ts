// A language's display name from a stream's language code (upstream `languageName`, W/ui/util/TrackSupport.kt), in the
// app's language; one copy for the title pages, the player and the photo viewer.
import type { Translate } from './format'

// ISO 639-2/B codes that Intl.DisplayNames does not know in every browser (it wants 639-2/T or 639-1).
const BIBLIOGRAPHIC: Record<string, string> = {
  alb: 'sq', arm: 'hy', baq: 'eu', bur: 'my', chi: 'zh', cze: 'cs', dut: 'nl', fre: 'fr', geo: 'ka', ger: 'de',
  gre: 'el', ice: 'is', mac: 'mk', mao: 'mi', may: 'ms', per: 'fa', rum: 'ro', slo: 'sk', tib: 'bo', wel: 'cy',
}

const namers = new Map<string, Intl.DisplayNames | null>()
function namer(locale: string | undefined): Intl.DisplayNames | null {
  const key = locale ?? ''
  if (!namers.has(key)) {
    try {
      namers.set(key, new Intl.DisplayNames(locale ? [locale] : undefined, { type: 'language' }))
    } catch {
      namers.set(key, null)
    }
  }
  return namers.get(key) ?? null
}

/** "Unknown" for no code or "und"; the language's name in `locale` (the app's language); else the code in capitals. */
export function languageName(t: Translate, code: string | null | undefined, locale?: string): string {
  if (!code || code === 'und') return t('unknown')
  const c = BIBLIOGRAPHIC[code.toLowerCase()] ?? code
  try {
    const n = namer(locale)?.of(c)
    // an unknown code comes back as itself ("qaa"), "und" as "root"
    if (n && n !== 'root' && n.toLowerCase() !== c.toLowerCase()) return n
  } catch {
    // not a valid language tag
  }
  return code.toUpperCase()
}
