// Tests of the finish step's order: claim, sign in with the one-time password, set the new password, and only then done; nothing after a failure.
import { describe, expect, it } from 'vitest'
import type { SavedServer } from '../session'
import { SignupError } from './errors'
import { finishWithPassword } from './finish'

const server = { id: 's', url: 'https://media.example' } as SavedServer

function fakes(fail?: 'claim' | 'signIn' | 'setPassword') {
  const steps: string[] = []
  return {
    steps,
    opts: {
      api: {
        claim: async () => {
          steps.push('claim')
          if (fail === 'claim') throw new SignupError('wrong_state', 'expired')
          return { username: 'Dana', oneTimePassword: 'otp-123' }
        },
        done: async (_ticket: string, authorization?: string | null) => {
          steps.push(authorization ? `done as ${authorization}` : 'done')
        },
      },
      server,
      ticket: 't'.repeat(43),
      password: 'new secret',
      signIn: async (_s: SavedServer, name: string, pw: string) => {
        steps.push(`signIn ${name} ${pw}`)
        if (fail === 'signIn') throw new Error('401')
        return { api: { authorizationHeader: 'MediaBrowser Token="person"' } as never, user: { id: 'u1' } as never }
      },
      setPassword: async (_s: unknown, current: string, next: string) => {
        steps.push(`setPassword ${current} -> ${next}`)
        if (fail === 'setPassword') throw new Error('500')
      },
    },
  }
}

describe('finishWithPassword', () => {
  it('signs in with the one-time password, sets the new one, then says done', async () => {
    const { steps, opts } = fakes()
    expect(await finishWithPassword(opts)).toEqual({ username: 'Dana' })
    expect(steps).toEqual(['claim', 'signIn Dana otp-123', 'setPassword otp-123 -> new secret', 'done as MediaBrowser Token="person"'])
  })

  it('puts the person on our no-password list before leaving the password empty, and stops if that fails', async () => {
    const { steps, opts } = fakes()
    const mark = async () => void steps.push('markNoPassword')
    await finishWithPassword({ ...opts, password: '', markNoPassword: mark })
    expect(steps).toEqual(['claim', 'signIn Dana otp-123', 'markNoPassword', 'setPassword otp-123 -> ', 'done as MediaBrowser Token="person"'])
    const kept = fakes()
    await finishWithPassword({ ...kept.opts, markNoPassword: mark })
    expect(kept.steps).not.toContain('markNoPassword')
    const failing = fakes()
    await expect(finishWithPassword({ ...failing.opts, password: '', markNoPassword: async () => Promise.reject(new Error('503')) })).rejects.toBeTruthy()
    expect(failing.steps).toEqual(['claim', 'signIn Dana otp-123'])
  })

  it('never says done when Jellyfin did not take the new password', async () => {
    for (const where of ['claim', 'signIn', 'setPassword'] as const) {
      const { steps, opts } = fakes(where)
      await expect(finishWithPassword(opts)).rejects.toBeTruthy()
      expect(steps.some((x) => x.startsWith('done'))).toBe(false)
    }
  })
})
