// One admin action at a time: busy while it runs (with the row it runs for), an error notice in the caller's words when it fails, and the caller's refresh after it either way.
import { useRef, useState } from 'react'
import { notice } from './notices'

/**
 * `key` names what the action runs for (a list row), so that row's button shows the spinner and the failure can name
 * it. While an action runs, `run` starts nothing else: a second click, on this row or another, does nothing (two
 * overlapping "Send new link" would set two one-time passwords, security review 24 row 15).
 */
export function useAdminAction<K = undefined>(
  failed: (e: unknown, key: K) => string,
  after?: () => unknown,
): { busy: boolean; busyKey: K | undefined; run: (work: () => Promise<void>, key?: K) => Promise<void> } {
  const [active, setActive] = useState<{ key: K } | null>(null)
  const running = useRef(false)
  const run = async (work: () => Promise<void>, key?: K) => {
    if (running.current) return
    running.current = true
    setActive({ key: key as K })
    try {
      await work()
    } catch (e) {
      notice(failed(e, key as K), { kind: 'error' })
    } finally {
      running.current = false
      setActive(null)
      void after?.()
    }
  }
  return { busy: active !== null, busyKey: active?.key, run }
}
