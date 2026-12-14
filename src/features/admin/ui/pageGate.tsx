// A draft page before its form can show: no permission, then the error while nothing was read, then grey rows; null once it is ready.
import type { ReactNode } from 'react'
import { isForbiddenError } from '../shell/gate'
import { AdminForbidden } from './AdminForbidden'
import { BlockError, BlockLoading } from './BlockStates'
import { DashPage } from './PageBar'

type Read = { isError: boolean; error: unknown; refetch: () => unknown }

/** The page (its bar and the state) while `reads` forbid it or `ready` is false; Retry reads them all again. */
export function pageGate(name: string, bar: ReactNode, reads: readonly Read[], ready: boolean): ReactNode {
  const state = reads.some((q) => q.isError && isForbiddenError(q.error)) ? (
    <AdminForbidden />
  ) : ready ? null : reads.some((q) => q.isError) ? (
    <BlockError onRetry={() => void Promise.all(reads.map((q) => q.refetch()))} />
  ) : (
    <BlockLoading />
  )
  return (
    state && (
      <DashPage name={name}>
        {bar}
        {state}
      </DashPage>
    )
  )
}
