// Which characters may stand in text the server keeps or passes on: `control` (C0 and DEL) never makes a query, a folder or a Jellyfin name; `hidden` adds what an administrator would not see or what could reorder their screen (C1, zero-width and direction marks, the BOM).

/** C0 controls and DEL. */
export function isControl(c: number): boolean {
  return c < 0x20 || c === 0x7f
}

/** Controls (C0, DEL, C1), zero-width characters, direction marks (Arabic letter mark included) and the BOM. */
export function isHidden(c: number): boolean {
  return (
    c < 0x20 ||
    (c >= 0x7f && c <= 0x9f) ||
    c === 0x061c ||
    (c >= 0x200b && c <= 0x200f) ||
    (c >= 0x202a && c <= 0x202e) ||
    (c >= 0x2060 && c <= 0x2069) ||
    c === 0xfeff
  )
}

const some = (v: string, test: (c: number) => boolean) => {
  for (const ch of v) if (test(ch.codePointAt(0)!)) return true
  return false
}

/** Holds a C0 control or DEL: refused in queries, folder names and Jellyfin names. */
export const hasControlChars = (v: string): boolean => some(v, isControl)

/** Holds a character `isHidden` names: refused in names an administrator reads. */
export const hasHiddenChars = (v: string): boolean => some(v, isHidden)
