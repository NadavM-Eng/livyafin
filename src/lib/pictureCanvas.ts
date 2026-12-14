// Draws the chosen square of a picture on a canvas and returns it as the 512 px JPEG that is uploaded: the only form in which a user picture is ever sent (no EXIF, no SVG, bounded size).

export const PICTURE_SIDE = 512

/** Null when the browser gives no canvas or no blob; throws when the canvas is tainted. `sx`, `sy`, `side` are in the picture's own pixels. */
export async function squareJpeg(img: CanvasImageSource, sx: number, sy: number, side: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas')
  canvas.width = PICTURE_SIDE
  canvas.height = PICTURE_SIDE
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  // a see-through picture would turn black as a JPEG
  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, PICTURE_SIDE, PICTURE_SIDE)
  ctx.drawImage(img, sx, sy, side, side, 0, 0, PICTURE_SIDE, PICTURE_SIDE)
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
}
