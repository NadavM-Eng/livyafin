// The waiting panel's helpers: kinds and groups of requests, the badge count, durations, language names and the name clash check.
import { describe, expect, it } from 'vitest'
import { plainSignupApi } from '../../../api/signup/plainApi'
import type { SignupRow } from '../../../api/signup'
import { badgeCount, daysLeft, deviceSeen, durationText, findAccount, isLockedOut, groupRows, kindOf, languageName } from './signupsModel'

const NOW = Date.parse('2026-12-08T12:00:00Z')

async function rows(): Promise<SignupRow[]> {
  const api = plainSignupApi({ now: () => NOW, fixtures: true })
  return api.admin.list(['pending', 'approving', 'unfinished', 'approved'])
}

describe('signupsModel', () => {
  it('gives each request its kind', async () => {
    const all = await rows()
    const kinds = Object.fromEntries(all.map((r) => [r.id, kindOf(r, 'fx-admin-a', NOW)]))
    expect(kinds).toMatchObject({ 'fx-pending-he': 'waiting', 'fx-approving-other': 'busy', 'fx-unfinished': 'unfinished', 'fx-approved': 'approved' })
    // the same lease seen by its own holder (a closed tab): approval can go on
    const other = all.find((r) => r.id === 'fx-approving-other')!
    expect(kindOf(other, 'fx-admin-b', NOW)).toBe('waiting')
    expect(kindOf({ ...other, jellyfinUserId: 'x' }, 'fx-admin-b', NOW)).toBe('unfinished')
  })

  it('groups newest first and counts what waits for the owner', async () => {
    const all = await rows()
    const { decide, later } = groupRows(all, 'fx-admin-a', NOW)
    const signups = (list: SignupRow[]) => list.filter((r) => r.kind === 'signup').map((r) => r.id)
    expect(signups(decide)).toEqual(['fx-pending-he', 'fx-approving-other', 'fx-pending-en', 'fx-pending-old'])
    expect(signups(later)).toEqual(['fx-unfinished', 'fx-approved', 'fx-approved-mail-failed', 'fx-approved-link-expired'])
    // resets share the list: waiting ones to decide, approved and unfinished ones later
    expect(decide.filter((r) => r.kind === 'reset').every((r) => r.state === 'pending')).toBe(true)
    expect(later.filter((r) => r.kind === 'reset').map((r) => r.state).sort()).toEqual(['approved', 'unfinished'])
    expect(badgeCount(all, 'fx-admin-a', NOW)).toBe(all.filter((r) => r.state !== 'approved').length)
  })

  it('writes durations, days left and language names', () => {
    expect(durationText(2 * 3_600_000 + 5, 'en')).toBe('2 hours')
    expect(durationText(6 * 86_400_000, 'en')).toBe('6 days')
    expect(durationText(10_000, 'en')).toBe('1 minute')
    expect(daysLeft(new Date(NOW + 4.2 * 86_400_000).toISOString(), NOW)).toBe(5)
    expect(daysLeft(new Date(NOW - 1).toISOString(), NOW)).toBe(0)
    expect(languageName('he')).toBe('עברית')
    expect(languageName('en')).toBe('English')
  })
})

describe('reset helpers', () => {
  it('tells a lockout by wrong passwords from an account disabled on purpose', () => {
    expect(isLockedOut({ IsDisabled: true, InvalidLoginAttemptCount: 5, LoginAttemptsBeforeLockout: 5 }, true)).toBe(true)
    expect(isLockedOut({ IsDisabled: true, InvalidLoginAttemptCount: 3, LoginAttemptsBeforeLockout: 0 }, true)).toBe(true)
    expect(isLockedOut({ IsDisabled: true, InvalidLoginAttemptCount: 0, LoginAttemptsBeforeLockout: 3 }, true)).toBe(false)
    expect(isLockedOut({ IsDisabled: true, InvalidLoginAttemptCount: 9, LoginAttemptsBeforeLockout: -1 }, true)).toBe(false)
    expect(isLockedOut({ IsDisabled: false, InvalidLoginAttemptCount: 9, LoginAttemptsBeforeLockout: 3 }, true)).toBe(false)
    // before Jellyfin 12 (or unknown) the count says nothing: every disabled account needs the owner's tick
    expect(isLockedOut({ IsDisabled: true, InvalidLoginAttemptCount: 5, LoginAttemptsBeforeLockout: 5 }, false)).toBe(false)
    expect(isLockedOut({ IsDisabled: true, InvalidLoginAttemptCount: 5, LoginAttemptsBeforeLockout: 5 }, null)).toBe(false)
  })

  it('finds the named account ignoring case, with its admin and locked state', () => {
    const users = [
      { Id: 'AAAA-BBBB', Name: 'Dana', LastLoginDate: '2026-12-01T10:00:00Z', Policy: { IsDisabled: true, InvalidLoginAttemptCount: 3, LoginAttemptsBeforeLockout: 3 } },
      { Id: 'cc', Name: 'Boss', Policy: { IsAdministrator: true } },
    ]
    const one = (r: ReturnType<typeof findAccount>) => (r.kind === 'one' ? r.account : null)
    expect(findAccount('dana', users, true)).toEqual({ kind: 'one', account: { id: 'aaaabbbb', name: 'Dana', admin: false, disabled: true, lockedOut: true, lastLogin: '2026-12-01T10:00:00Z' } })
    expect(one(findAccount('dana', users, false))?.lockedOut).toBe(false)
    expect(one(findAccount('BOSS', users, true))?.admin).toBe(true)
    expect(findAccount('Nobody', users, true)).toEqual({ kind: 'none' })
  })

  it('approves nothing when more than one account has the name (security review 12, N3)', () => {
    // Jellyfin keeps these apart (ordinal compare after ToUpperInvariant); here both are "José"
    const users = [
      { Id: 'aa', Name: 'José', Policy: {} },
      { Id: 'bb', Name: 'José', Policy: {} },
      { Id: 'cc', Name: 'Dana', Policy: {} },
    ]
    expect(findAccount('José', users, true)).toEqual({ kind: 'many', count: 2 })
    expect(findAccount('josé', users, true)).toEqual({ kind: 'many', count: 2 })
    // a match without an id is not an account
    expect(findAccount('Dana', [...users, { Id: null, Name: 'DANA' }], true)).toMatchObject({ kind: 'one', account: { id: 'cc' } })
  })

  it('says whether the asking device is signed in to this account', () => {
    const devices = [{ Id: 'dev-1', Name: 'Edge', AppName: 'Wholphin Web', DateLastActivity: '2026-12-06T10:00:00Z', LastUserId: 'aaaa-bbbb' }]
    expect(deviceSeen('dev-1', devices, 'AAAABBBB')).toEqual({ seen: true, name: 'Edge · Wholphin Web', lastUsed: '2026-12-06T10:00:00Z' })
    expect(deviceSeen('dev-2', devices, 'aaaabbbb')).toEqual({ seen: false })
    expect(deviceSeen(null, devices, 'aaaabbbb')).toBeNull()
  })

  it('never counts a device signed in to someone else (an admin or all-devices user sees every device)', () => {
    const stranger = [{ Id: 'dev-1', Name: 'Edge', AppName: 'Wholphin Web', DateLastActivity: '2026-12-06T10:00:00Z', LastUserId: 'guest0000' }]
    expect(deviceSeen('dev-1', stranger, 'aaaabbbb')).toEqual({ seen: false })
    expect(deviceSeen('dev-1', [{ Id: 'dev-1', LastUserId: null }], 'aaaabbbb')).toEqual({ seen: false })
  })
})
