// The picture being placed in a round crop (account and admin picture dialogs): the chosen file decoded (or why not), its crop, the view's size read from the frame it opens in, and the square inside the circle as the JPEG that is uploaded.
import { useEffect, useRef, useState } from 'react'
import { centreCrop, sourceSquare, zoomAt, type Crop } from '../../lib/cropMath'
import { squareJpeg } from '../../lib/pictureCanvas'

export interface CropPicture {
  url: string
  img: HTMLImageElement
  /** The view's side in CSS pixels: `maxView`, or less where the frame is narrower. */
  view: number
  crop: Crop
}

const sizeOf = (img: HTMLImageElement) => ({ w: img.naturalWidth, h: img.naturalHeight })

/** `onUnreadable(true)` when a chosen file is not a picture this browser can decode, `(false)` when another is chosen. */
export function useCropPicture(maxView: number, onUnreadable?: (unreadable: boolean) => void) {
  const [picture, setPicture] = useState<CropPicture | null>(null)
  const frame = useRef<HTMLDivElement>(null)

  // the object URL lives as long as the chosen file
  const url = picture?.url
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])

  const choose = (file: File | undefined) => {
    if (!file) return
    onUnreadable?.(false)
    // an empty type is a file the system did not recognise: let the decoder decide
    if (file.type && !file.type.startsWith('image/')) return onUnreadable?.(true)
    const next = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(next)
        return onUnreadable?.(true)
      }
      // the width the dialog really leaves, so a large interface scale never overflows a phone
      const view = Math.floor(Math.min(maxView, frame.current?.clientWidth || maxView))
      setPicture({ url: next, img, view, crop: centreCrop(sizeOf(img), view) })
    }
    // e.g. HEIC in a browser that cannot decode it
    img.onerror = () => {
      URL.revokeObjectURL(next)
      onUnreadable?.(true)
    }
    img.src = next
  }

  const setCrop = (crop: Crop) => setPicture((p) => p && { ...p, crop })
  const zoom = (factor: number) => picture && setCrop(zoomAt(picture.crop, sizeOf(picture.img), picture.view, factor))

  /** The square inside the circle as the uploaded JPEG; null when the picture cannot be drawn. */
  const square = async (): Promise<Blob | null> => {
    if (!picture) return null
    const { sx, sy, size } = sourceSquare(picture.crop, sizeOf(picture.img), picture.view)
    // a picture that taints the canvas (an SVG with foreignObject) makes toBlob throw
    try {
      return await squareJpeg(picture.img, sx, sy, size)
    } catch {
      return null
    }
  }

  return { frame, picture, choose, setCrop, zoom, square }
}
