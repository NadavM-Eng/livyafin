// A query string as Seerr accepts it, written the same way by the browser and by our server: every key and value percent-encoded per RFC 3986 (a space as %20, never '+'; ! ' ( ) * too), because Seerr's request validator refuses the rest. Pure, imports nothing: the server bundles it.

/** A lone surrogate half becomes U+FFFD, as URLSearchParams does, so encodeURIComponent never throws on it. */
const wellFormed = (v: string): string => v.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\ufffd')

/** encodeURIComponent plus the sub-delimiters it leaves alone (!'()*). */
const encodeRfc3986 = (v: string): string =>
  encodeURIComponent(wellFormed(v)).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)

/** `k=v&k=v` for Seerr, without the leading '?'; an empty list gives ''. */
export function rfc3986Query(pairs: Iterable<readonly [string, string]>): string {
  return Array.from(pairs, ([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`).join('&')
}
