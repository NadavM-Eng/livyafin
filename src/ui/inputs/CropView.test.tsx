// The round crop view: an arrow key moves the picture by 8 and a drag moves it with the pointer, both kept covering the view.
// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Crop } from '../../lib/cropMath'
import { CropView } from './CropView'
import type { CropPicture } from './useCropPicture'

// jsdom lays nothing out and has no pointer capture: the view is drawn at its own size, 100 wide
const proto = HTMLElement.prototype as unknown as Record<string, unknown>
let rects: ReturnType<typeof vi.spyOn>
beforeAll(() => {
  rects = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(0, 0, 100, 100))
  proto.setPointerCapture = () => {}
})
afterAll(() => {
  rects.mockRestore()
  delete proto.setPointerCapture
})
afterEach(cleanup)

/** A 400 × 200 picture in a 100 view: at zoom 1 it is drawn 200 × 100, centred at x = −50, and x stays within −100 … 0. */
function setup() {
  const img = new Image()
  Object.defineProperties(img, { naturalWidth: { value: 400 }, naturalHeight: { value: 200 } })
  const picture: CropPicture = { url: 'blob:picture', img, view: 100, crop: { zoom: 1, x: -50, y: 0 } }
  const onCrop = vi.fn<(c: Crop) => void>()
  render(<CropView picture={picture} onCrop={onCrop} label="Place the picture" />)
  return { view: document.querySelector<HTMLElement>('[role="img"]')!, onCrop }
}

const pointer = (el: HTMLElement, type: string, x: number, y = 50) => {
  const e = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 })
  Object.assign(e, { pointerId: 1, pointerType: 'mouse', isPrimary: true })
  act(() => void el.dispatchEvent(e))
}

describe('CropView', () => {
  it('moves the picture right by 8 on ArrowLeft', () => {
    const { view, onCrop } = setup()
    fireEvent.keyDown(view, { key: 'ArrowLeft' })
    expect(onCrop).toHaveBeenLastCalledWith({ zoom: 1, x: -42, y: 0 })
  })

  it('follows a drag, and stops at the picture’s edge', () => {
    const { view, onCrop } = setup()
    pointer(view, 'pointerdown', 50)
    pointer(view, 'pointermove', 70)
    expect(onCrop).toHaveBeenLastCalledWith({ zoom: 1, x: -30, y: 0 })
    pointer(view, 'pointermove', 200)
    expect(onCrop).toHaveBeenLastCalledWith({ zoom: 1, x: 0, y: 0 })
    pointer(view, 'pointerup', 200)
    onCrop.mockClear()
    pointer(view, 'pointermove', 10)
    expect(onCrop).not.toHaveBeenCalled()
  })
})
