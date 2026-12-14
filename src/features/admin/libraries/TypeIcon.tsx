// The small stroke icon of a library's content type in the Libraries list (film, screen, note, book, video).
import { dpCss } from '../../../theme/scale'
import { GLYPHS } from '../../../ui/web/glyphs'

export function TypeIcon({ type }: { type: string | null | undefined }) {
  const glyph = type === 'movies' ? 'film' : type === 'tvshows' ? 'screen' : type === 'music' || type === 'musicvideos' ? 'note' : type === 'books' ? 'book' : 'library'
  return (
    <svg width={dpCss(20)} height={dpCss(20)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flex: 'none' }}>
      {GLYPHS[glyph]}
    </svg>
  )
}
