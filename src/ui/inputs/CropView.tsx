// The round crop of a user picture (account and admin picture dialogs): the picture scaled in a square view with a ring where the round picture will be; drag to move, wheel, + and − to zoom, arrow keys to move.
import clsx from 'clsx'
import { useRef, type DragEvent, type KeyboardEvent } from 'react'
import { clampCrop, cropScale, zoomAt, type Crop } from '../../lib/cropMath'
import styles from './CropView.module.css'
import type { CropPicture } from './useCropPicture'

export type CropViewProps = {
  picture: CropPicture
  onCrop: (crop: Crop) => void
  /** Its accessible name: how to place the crop. */
  label: string
  className?: string
  /** A file dropped on the view (the account dialog takes it as the new picture). */
  onDrop?: (e: DragEvent) => void
} & { [key: `data-${string}`]: string | boolean | undefined }

const STEP = 8
const MOVES: Record<string, [number, number]> = { ArrowLeft: [STEP, 0], ArrowRight: [-STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] }

export function CropView({ picture, onCrop, label, className, onDrop, ...data }: CropViewProps) {
  const drag = useRef<{ x: number; y: number; c: Crop } | null>(null)
  const { url, img, view, crop } = picture
  const size = { w: img.naturalWidth, h: img.naturalHeight }
  const s = cropScale(size, view, crop.zoom)

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const move = MOVES[e.key]
    if (move) onCrop(clampCrop({ ...crop, x: crop.x + move[0], y: crop.y + move[1] }, size, view))
    else if (e.key === '+' || e.key === '=') onCrop(zoomAt(crop, size, view, 1.15))
    else if (e.key === '-') onCrop(zoomAt(crop, size, view, 1 / 1.15))
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  return (
    <div
      {...data}
      className={clsx(styles.view, className)}
      style={{ inlineSize: view, blockSize: view }}
      tabIndex={0}
      role="img"
      aria-label={label}
      onKeyDown={onKey}
      onWheel={(e) => {
        const r = e.currentTarget.getBoundingClientRect()
        onCrop(zoomAt(crop, size, view, e.deltaY < 0 ? 1.1 : 1 / 1.1, ((e.clientX - r.left) / r.width) * view, ((e.clientY - r.top) / r.height) * view))
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { x: e.clientX, y: e.clientY, c: crop }
      }}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const k = view / e.currentTarget.getBoundingClientRect().width
        onCrop(clampCrop({ ...d.c, x: d.c.x + (e.clientX - d.x) * k, y: d.c.y + (e.clientY - d.y) * k }, size, view))
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDragOver={onDrop && ((e) => e.preventDefault())}
      onDrop={onDrop}
    >
      <img
        src={url}
        alt=""
        draggable={false}
        className={styles.img}
        style={{ inlineSize: size.w * s, blockSize: size.h * s, transform: `translate(${crop.x}px, ${crop.y}px)` }}
      />
      <span className={styles.circle} aria-hidden="true" />
    </div>
  )
}
