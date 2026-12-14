// itemQuery: every single-item load uses the one shared item key, so the item route and the page it opens share a cache entry.
import { describe, expect, it } from 'vitest'
import { itemQuery } from './itemQuery'
import { itemKey } from './queryKeys'

describe('itemQuery', () => {
  it('uses the shared item key', () => {
    expect(itemQuery({} as never, 'u', 'abc').queryKey).toEqual(itemKey('abc'))
  })
})
