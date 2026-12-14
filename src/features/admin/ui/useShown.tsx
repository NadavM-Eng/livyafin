// "Show N more" under a long list: how many rows show, back to the first page when the filter changes, and the button that adds the next page.
import { useState } from 'react'
import { WebButton } from '../../../ui/web/WebButton'

/** `first` rows at the start, `step` more per click. */
export function useShown(step: number, first = step) {
  const [count, setCount] = useState(first)
  return {
    count,
    reset: () => setCount(first),
    /** The "Show N more" button while rows are hidden (`label` gets N); null when every row shows. */
    moreButton: (total: number, label: (n: number) => string, marker: Record<`data-${string}`, string | boolean>) =>
      count < total ? (
        <WebButton kind="text" onClick={() => setCount((n) => n + step)} {...marker}>
          {label(Math.min(step, total - count))}
        </WebButton>
      ) : null,
  }
}
