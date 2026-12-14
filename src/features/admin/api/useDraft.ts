// Draft state for the long admin pages (User, Library, Server, Transcoding, Network): changed paths, dirty count, summary and a router blocker; `draftPart` hands one part of it to the panel that edits it.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBlocker, type Blocker } from 'react-router'
import { cloneJson, diffPaths, setPath, type PathChange, type PathSegment } from './configQueue'

export interface Draft<T extends object> {
  /** The value to render: the server value with the edits on top. */
  value: T
  /** Paths the user changed relative to the server value. */
  changes: PathChange[]
  dirtyCount: number
  dirty: boolean
  /** Dotted names of the changed paths, for a "N changes" summary. */
  summary: string[]
  set: (path: readonly PathSegment[], value: unknown) => void
  /** Replace the whole draft (an editor that returns a new object). */
  replace: (next: T) => void
  reset: () => void
  /** Blocks in-app navigation and tab close while dirty; `blocker.proceed()` / `reset()` answer a prompt. */
  blocker: Blocker
}

/** What a form needs of a draft: its value, its changes and the setter (a page's whole draft, or a panel's view of it). */
export type DraftEdits<T extends object> = Pick<Draft<T>, 'value' | 'changes' | 'set'>

const samePath = (a: readonly PathSegment[], b: readonly PathSegment[]) =>
  a.length === b.length && a.every((s, i) => s === b[i])

/**
 * Edits on top of `serverValue`. The draft is derived (server value plus the user's edits), so when the server
 * value changes while the user is editing, only the paths the user touched stay edited; every other field follows the server.
 */
export function useDraft<T extends object>(serverValue: T | undefined): Draft<T> {
  const [edits, setEdits] = useState<PathChange[]>([])

  const value = useMemo(() => {
    if (!serverValue) return serverValue as unknown as T
    let out = serverValue
    for (const e of edits) out = setPath(out, e.path, cloneJson(e.value))
    return out
  }, [serverValue, edits])

  const changes = useMemo(() => (serverValue ? diffPaths(serverValue, value) : []), [serverValue, value])

  const set = useCallback((path: readonly PathSegment[], v: unknown) => {
    setEdits((prev) => [...prev.filter((e) => !samePath(e.path, path)), { path, value: v }])
  }, [])

  const serverRef = useRef(serverValue)
  useEffect(() => {
    serverRef.current = serverValue
  }, [serverValue])

  const replace = useCallback((next: T) => {
    const base = serverRef.current
    setEdits(base ? diffPaths(base, next) : [])
  }, [])

  const reset = useCallback(() => setEdits([]), [])

  const dirty = changes.length > 0
  const blocker = useLeaveGuard(dirty)

  return {
    value,
    changes,
    dirtyCount: changes.length,
    dirty,
    summary: changes.map((c) => c.path.join('.')),
    set,
    replace,
    reset,
    blocker,
  }
}

/** While `dirty`, leaving for another page asks first (the Save bar answers the blocker), and so does closing the tab. */
export function useLeaveGuard(dirty: boolean): Blocker {
  const dirtyRef = useRef(dirty)
  useEffect(() => {
    dirtyRef.current = dirty
  }, [dirty])
  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirtyRef.current && currentLocation.pathname !== nextLocation.pathname)
  useEffect(() => {
    if (!dirty) return
    const onUnload = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', onUnload)
    return () => window.removeEventListener('beforeunload', onUnload)
  }, [dirty])
  return blocker
}

/** One part of a draft as the panel that edits it sees it: its value, a setter per field, and whether a field has an unsaved change. */
export interface DraftPart<P> {
  value: P
  set: <K extends keyof P & string>(k: K, v: P[K]) => void
  changed: (k: keyof P & string) => boolean
}

export function draftPart<T extends object, K extends keyof T & string>(draft: DraftEdits<T>, part: K): DraftPart<T[K]> {
  return {
    value: draft.value[part],
    set: (k, v) => draft.set([part, k], v),
    changed: (k) => draft.changes.some((c) => c.path[0] === part && c.path[1] === k),
  }
}
