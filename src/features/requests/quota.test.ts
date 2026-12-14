// Tests the quota line: hidden without limits, the films and seasons left (each with its own plural), and "used up" with Seerr's rolling window.
import { describe, expect, it } from 'vitest'
import { quotaBlocks, quotaDays, quotaText, quotaView, usedUpText } from './quota'

/** Renders keys as "key{json}" so the chosen key and its values can be read. */
const t = (key: string, o?: Record<string, unknown>) => (o ? `${key}${JSON.stringify(o)}` : key)

describe('quotaView', () => {
  it('is hidden when Seerr sets no limit', () => {
    expect(quotaView(null)).toEqual({ kind: 'none' })
    expect(quotaView({ movie: { used: 3, restricted: false }, tv: { limit: 0, used: 1 } })).toEqual({ kind: 'none' })
  })

  it('without any limit, whatever else Seerr sends, nothing shows and no Request button is held back', () => {
    const noLimits = [
      {},
      { movie: {}, tv: {} },
      // what Seerr answers for a person without limits: limit 0, nothing remaining, and a window or none
      { movie: { days: 7, limit: 0, used: 0, remaining: 0, restricted: false }, tv: { days: 7, limit: 0, used: 0, remaining: 0, restricted: false } },
      { movie: { days: 0, limit: 0, used: 12 }, tv: { days: 0, limit: 0, used: 30 } },
      { movie: { limit: 0, restricted: true }, tv: { restricted: true } },
    ]
    for (const q of noLimits) {
      expect(quotaView(q), JSON.stringify(q)).toEqual({ kind: 'none' })
      expect(quotaText(quotaView(q), t)).toBeNull()
      expect(quotaBlocks(q, 'movie') || quotaBlocks(q, 'tv'), JSON.stringify(q)).toBe(false)
    }
  })

  it('keeps Seerr\'s window of 7 days when it sends none, and no window when it sends 0 (Seerr 3.5.2)', () => {
    expect(quotaView({ movie: { limit: 5, used: 1 } })).toMatchObject({ kind: 'left', films: 4, days: 7 })
    expect(quotaView({ movie: { days: 0, limit: 5, used: 1, remaining: 4 }, tv: {} })).toEqual({ kind: 'left', films: 4, seasons: null, days: 0 })
    expect(quotaView({ movie: { days: 0, limit: 2, remaining: 0, restricted: true } })).toEqual({ kind: 'usedUp', days: 0 })
    expect(quotaDays({ movie: { days: 0, limit: 2 } }, 'movie')).toBe(0)
  })

  it('counts what is left of each limited kind', () => {
    expect(quotaView({ movie: { days: 7, limit: 10, used: 7, remaining: 3 }, tv: { days: 7, limit: 10, used: 4, remaining: 6 } })).toEqual({
      kind: 'left',
      films: 3,
      seasons: 6,
      days: 7,
    })
    // remaining missing: limit - used; only films limited
    expect(quotaView({ movie: { days: 14, limit: 5, used: 2 }, tv: {} })).toEqual({ kind: 'left', films: 3, seasons: null, days: 14 })
  })

  it('is used up when every limited kind is', () => {
    expect(quotaView({ movie: { days: 7, limit: 2, used: 2, remaining: 0, restricted: true }, tv: {} })).toEqual({ kind: 'usedUp', days: 7 })
    // one kind still has room: the line counts both
    expect(quotaView({ movie: { limit: 2, remaining: 0, restricted: true }, tv: { limit: 4, remaining: 4 } })).toMatchObject({ kind: 'left', films: 0, seasons: 4 })
  })
})

describe('quotaText', () => {
  it('builds the sentence from phrases that take their own plural', () => {
    expect(quotaText({ kind: 'left', films: 3, seasons: 6, days: 7 }, t)).toBe(
      'web_request_quota{"films":"web_request_quota_films_n{\\"count\\":3}","seasons":"web_request_quota_seasons_n{\\"count\\":6}"}',
    )
    expect(quotaText({ kind: 'left', films: null, seasons: 1, days: 7 }, t)).toBe('web_request_quota_one{"what":"web_request_quota_seasons_n{\\"count\\":1}"}')
  })

  it('names the window when it is not a week', () => {
    expect(quotaText({ kind: 'left', films: 1, seasons: 2, days: 30 }, t)).toContain('web_request_quota_days')
    expect(quotaText({ kind: 'left', films: 1, seasons: null, days: 30 }, t)).toContain('"days":30')
  })

  it('says the limit is used up, and nothing when there is no limit', () => {
    expect(quotaText({ kind: 'usedUp', days: 7 }, t)).toBe('web_request_quota_used')
    expect(quotaText({ kind: 'usedUp', days: 3 }, t)).toBe('web_request_quota_used_days{"days":3}')
    expect(quotaText({ kind: 'none' }, t)).toBeNull()
  })

  it('says no "this week" when the limit has no window (Seerr 3.5.2 lets it be a total)', () => {
    expect(quotaText({ kind: 'left', films: 4, seasons: null, days: 0 }, t)).toBe('web_request_quota_one_total{"what":"web_request_quota_films_n{\\"count\\":4}"}')
    expect(quotaText({ kind: 'left', films: 1, seasons: 2, days: 0 }, t)).toContain('web_request_quota_total{')
    expect(quotaText({ kind: 'usedUp', days: 0 }, t)).toBe('web_request_quota_used_total')
    expect(usedUpText(t, 0)).toBe('web_request_quota_used_total')
  })
})

describe('quotaBlocks', () => {
  const q = { movie: { days: 7, limit: 2, used: 2, remaining: 0, restricted: true }, tv: { days: 10, limit: 6, used: 1, remaining: 5 } }

  it('disables only the kind whose limit is reached', () => {
    expect(quotaBlocks(q, 'movie')).toBe(true)
    expect(quotaBlocks(q, 'tv')).toBe(false)
    expect(quotaBlocks(null, 'movie')).toBe(false)
  })

  it("gives the bubble the kind's own window", () => {
    expect(usedUpText(t, quotaDays(q, 'movie'))).toBe('web_request_quota_used')
    expect(usedUpText(t, quotaDays(q, 'tv'))).toBe('web_request_quota_used_days{"days":10}')
  })
})
