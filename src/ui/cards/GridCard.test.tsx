// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { GridCard } from './GridCard'

afterEach(cleanup)

describe('GridCard placeholder -> loaded', () => {
  it('keeps the same focused element when the item arrives', () => {
    const { container, rerender } = render(<GridCard placeholder title=" " surfaceProps={{ tabIndex: -1 }} />)
    const surface = container.querySelector<HTMLElement>('[data-card-surface]')!
    surface.focus()
    expect(document.activeElement).toBe(surface)

    rerender(<GridCard title="Movie" href="/item/1" />)
    expect(container.querySelector('[data-card-surface]')).toBe(surface)
    expect(document.activeElement).toBe(surface)
  })
})
