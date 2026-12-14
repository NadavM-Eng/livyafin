// Small URL helpers: the host part of a URL, and setting one address parameter in place.
import type { NavigateOptions, SetURLSearchParams } from 'react-router'

/** `host` (name and port) of `url`; the text itself when it is not a URL. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/** Sets `key` to `value` in the address, or removes it when `value` is empty, replacing the history entry. */
export function setParam(setParams: SetURLSearchParams, key: string, value: string | null, opts?: NavigateOptions) {
  setParams(
    (prev) => {
      const next = new URLSearchParams(prev)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    },
    { ...opts, replace: true },
  )
}
