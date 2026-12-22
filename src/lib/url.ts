// Small URL helpers: the host part of a URL, whether two addresses are the same, and setting one address parameter in place.
import type { NavigateOptions, SetURLSearchParams } from 'react-router'

/** `host` (name and port) of `url`; the text itself when it is not a URL. */
export function hostOf(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

/** The same address, however it is written: host case, a default port, trailing slashes. */
export function sameAddress(a: string, b: string): boolean {
  const plain = (url: string) => {
    try {
      return new URL(url).href.replace(/\/+$/, '')
    } catch {
      return url
    }
  }
  return plain(a) === plain(b)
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
