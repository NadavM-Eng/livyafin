// The app's stroke icons (18dp in buttons, fields, menus and notices, 20dp in icon-only buttons; design D), drawn from glyphs.tsx in the text colour.
import type { CSSProperties } from 'react'
import { dpCss } from '../../theme/scale'
import { GLYPHS, type GlyphName } from './glyphs'

export type LineIconName = GlyphName

export function LineIcon({
  name,
  size = 18,
  strokeWidth = 2,
  className,
  style,
}: {
  name: LineIconName
  size?: number
  /** Heavier (2.2) for a tick that must read at a glance, lighter (1.8) for a large icon. */
  strokeWidth?: number
  className?: string
  style?: CSSProperties
}) {
  return (
    <svg
      className={className}
      width={dpCss(size)}
      height={dpCss(size)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      style={{ flex: 'none', ...style }}
    >
      {GLYPHS[name]}
    </svg>
  )
}
