// A stored `#RRGGBB` colour with an opacity in percent as a CSS colour, for the subtitle style in the player and the Settings preview.

/** `#RRGGBB` + opacity percent -> rgba() (upstream floors the alpha to 1/255 steps: under 0.4 %, not visible). */
export function rgba(hex: string, opacityPercent: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  const n = m ? parseInt(m[1], 16) : 0xffffff
  const a = Math.max(0, Math.min(100, opacityPercent)) / 100
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}
