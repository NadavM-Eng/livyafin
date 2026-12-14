// "Show N more": the first rows, the next page per click with its size in the label, gone when every row shows, and back to the start on reset.
// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useShown } from './useShown'

function List({ total }: { total: number }) {
  const shown = useShown(10, 4)
  return (
    <>
      <span data-testid="count">{shown.count}</span>
      {shown.moreButton(total, (n) => `${n} more`, { 'data-admin-more': 'x' })}
      <button type="button" onClick={shown.reset}>
        reset
      </button>
    </>
  )
}

describe('useShown', () => {
  it('adds a page per click, says how many, and starts over on reset', () => {
    render(<List total={16} />)
    expect(screen.getByTestId('count').textContent).toBe('4')
    act(() => fireEvent.click(screen.getByText('10 more')))
    expect(screen.getByTestId('count').textContent).toBe('14')
    act(() => fireEvent.click(screen.getByText('2 more')))
    expect(screen.queryByText(/more$/)).toBeNull()
    act(() => fireEvent.click(screen.getByText('reset')))
    expect(screen.getByTestId('count').textContent).toBe('4')
  })
})
