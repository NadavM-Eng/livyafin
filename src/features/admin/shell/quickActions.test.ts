// Tests of the quick-action registry rules: defaults, unknown ids dropped, order kept.
import { describe, expect, it } from 'vitest'
import { DEFAULT_QUICK_ACTIONS, QUICK_ACTIONS, quickActionById, resolveQuickActions } from './quickActions'

describe('resolveQuickActions', () => {
  it('gives the default set when nothing was saved', () => {
    expect(resolveQuickActions(undefined)).toEqual([...DEFAULT_QUICK_ACTIONS])
    expect(resolveQuickActions(null)).toEqual(['scan', 'addUser'])
  })
  it('keeps the saved order and drops unknown ids and repeats', () => {
    expect(resolveQuickActions(['restart', 'gone', 'scan', 'restart'])).toEqual(['restart', 'scan'])
  })
  it('keeps an empty choice empty', () => {
    expect(resolveQuickActions([])).toEqual([])
  })
})

describe('registry', () => {
  it('has unique ids and a label, an icon and a subject for each', () => {
    expect(new Set(QUICK_ACTIONS.map((a) => a.id)).size).toBe(QUICK_ACTIONS.length)
    for (const a of QUICK_ACTIONS) expect(a.labelKey && a.icon && a.subject).toBeTruthy()
  })
  it('shutdown and restart are danger actions behind a confirmation (board S-Overview-Users: no typed phrase)', () => {
    expect(quickActionById('restart')).toMatchObject({ kind: 'danger', confirm: expect.anything() })
    expect(quickActionById('shutdown')).toMatchObject({ kind: 'danger', confirm: expect.anything() })
    expect(quickActionById('shutdown')?.confirm?.typed).toBeUndefined()
  })
})
