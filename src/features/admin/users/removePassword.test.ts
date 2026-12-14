// Remove password on the user page: removed first, then (ticked) the shared mark switched off and read back; unticked leaves the switch alone.
import type { UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import { describe, expect, it } from 'vitest'
import { removePassword, SharedMarkError, type RemovePasswordCalls } from './removePassword'

function fake(opts: { dropMark?: boolean; failMark?: boolean } = {}) {
  const log: string[] = []
  const state = { password: 'set' as string | null, policy: { EnableUserPreferenceAccess: true } as UserPolicy }
  const calls: RemovePasswordCalls = {
    resetPassword: async () => {
      log.push('reset')
      state.password = null
    },
    markShared: async () => {
      log.push('mark')
      if (opts.failMark) throw new Error('refused')
      if (!opts.dropMark) state.policy = { ...state.policy, EnableUserPreferenceAccess: false }
    },
    getPolicy: async () => {
      log.push('read')
      return state.policy
    },
  }
  return { calls, log, state }
}

describe('removePassword', () => {
  it('removes the password, then switches off own name and password and reads it back', async () => {
    const { calls, log, state } = fake()
    await removePassword(calls, 'u1', true)
    expect(log).toEqual(['reset', 'mark', 'read'])
    expect(state).toMatchObject({ password: null, policy: { EnableUserPreferenceAccess: false } })
  })

  it('unticked (the person sets a new password of their own): only the password goes', async () => {
    const { calls, log, state } = fake()
    await removePassword(calls, 'u1', false)
    expect(log).toEqual(['reset'])
    expect(state.policy.EnableUserPreferenceAccess).toBe(true)
  })

  it('says so when the password went but the mark did not stick or was refused', async () => {
    const a = fake({ dropMark: true })
    await expect(removePassword(a.calls, 'u1', true)).rejects.toBeInstanceOf(SharedMarkError)
    expect(a.state.password).toBeNull()
    const b = fake({ failMark: true })
    await expect(removePassword(b.calls, 'u1', true)).rejects.toBeInstanceOf(SharedMarkError)
  })
})
