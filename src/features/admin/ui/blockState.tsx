// A query's first panel states in one call: the error while nothing was read yet, then grey rows until it has data.
import type { ReactNode } from 'react'
import { BlockError, BlockLoading } from './BlockStates'

/** A query's first states: the error while nothing was read yet, then grey rows until it has data; null after that, for the caller's own content. */
export function blockState(query: { isError: boolean; data: unknown; refetch: () => unknown }, rows?: number): ReactNode {
  if (query.isError && !query.data) return <BlockError onRetry={() => void query.refetch()} />
  if (!query.data) return <BlockLoading rows={rows} />
  return null
}
