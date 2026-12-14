// The one Seerr query encoder, on fixed inputs (security, d19): what the browser and our server both send.
import { describe, expect, it } from 'vitest'
import { rfc3986Query } from './seerrQuery'

const one = (v: string) => rfc3986Query([['q', v]]).slice('q='.length)

describe('rfc3986Query', () => {
  it('writes a space as %20 and a plus as %2B', () => {
    expect(one('a b')).toBe('a%20b')
    expect(one('C+ +')).toBe('C%2B%20%2B')
  })

  it("encodes the sub-delimiters encodeURIComponent leaves alone: ! ' ( ) *", () => {
    expect(one("!'()*")).toBe('%21%27%28%29%2A')
  })

  it('encodes & = # ? / % and non-ASCII', () => {
    expect(one('&=#?/%')).toBe('%26%3D%23%3F%2F%25')
    expect(one('é')).toBe('%C3%A9')
  })

  it('keeps the empty string empty, and joins pairs with &', () => {
    expect(one('')).toBe('')
    expect(rfc3986Query([])).toBe('')
    expect(rfc3986Query([['query', 'a b'], ['page', '2']])).toBe('query=a%20b&page=2')
    expect(rfc3986Query(new URLSearchParams('a=1&b=x y'))).toBe('a=1&b=x%20y')
  })

  it('turns a lone surrogate into U+FFFD instead of throwing, as URLSearchParams does', () => {
    expect(one('a\uD800b')).toBe('a%EF%BF%BDb')
    expect(one('\uDC00')).toBe('%EF%BF%BD')
    expect(one('😀')).toBe('%F0%9F%98%80')
    expect(rfc3986Query(new URLSearchParams([['q', 'a\uD800b']]))).toBe('q=a%EF%BF%BDb')
  })
})
