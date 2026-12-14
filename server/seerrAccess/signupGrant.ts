// The sign-up "Requests" tick, given when the person finishes setting up (admin side): skipped for an account left without a password, otherwise imported into Seerr with request permission as the person's own read allows; anything that cannot be done now waits in the administrator's list.
import type { SeerrConnectionState } from '../../src/api/seerrAccess/types.ts'
import type { JsonStore } from '../dataStore.ts'
import { latestOf, MAX_WAITING, newAskId, sweep, type AccessData } from './accessStore.ts'
import { GrantError, type Grant } from './grantAccess.ts'

/** Design: docs/spec/auth/seerr-no-sign-in-plan.md 4; security review 17, S1. */

export interface SignupTick {
  jellyfinUserId: string
  /** The name on the sign-up request. */
  name: string
  /** The administrator who ticked "Requests". */
  by: string
}

export type SignupGrantResult = 'granted' | 'skipped' | 'not_eligible' | 'queued'

export interface SignupGrantOptions {
  grant: Pick<Grant, 'afterSignup'>
  store: JsonStore<AccessData>
  connectionState: () => Promise<SeerrConnectionState>
  /** On the list of accounts left without a password (server/noPasswordList.ts). */
  noPassword: (jellyfinUserId: string) => boolean
  /** After a change: wakes the admin panel's live stream. */
  poke: () => void
  now?: () => number
  log?: (line: string) => void
}

export function createSignupGrant(o: SignupGrantOptions) {
  const now = o.now ?? Date.now
  const log = o.log ?? ((line: string) => console.log(line))
  const iso = () => new Date(now()).toISOString()

  /** `authorization`: the person's own sign-in from the finish; without one the tick waits for an administrator. */
  return async function afterSignupDone(tick: SignupTick, authorization: string | undefined | null): Promise<SignupGrantResult> {
    // left without a password at the finish: never given (the administrator sees them on that list)
    if (o.noPassword(tick.jellyfinUserId)) return 'skipped'
    try {
      const state = await o.connectionState()
      if (state !== 'ok') throw new GrantError(state === 'not_configured' ? 'not_configured' : 'unreachable', `Seerr: ${state}`)
      const { grant, name } = await o.grant.afterSignup(tick.jellyfinUserId, authorization)
      const at = iso()
      await o.store.mutate((d) => {
        sweep(d, now())
        d.asks.push({ id: newAskId(), jellyfinUserId: tick.jellyfinUserId, name: name || tick.name.slice(0, 120), reason: 'granted', note: null, state: 'approved', createdAt: at, decidedAt: at, decidedBy: tick.by, declineReason: null, granted: grant })
      })
      o.poke()
      return 'granted'
    } catch (e) {
      // disabled, shared or without a password: no request access, and nothing for an administrator to approve
      if (e instanceof GrantError && e.code === 'not_eligible') return 'not_eligible'
      log(`seerr access: a sign-up's Requests tick waits for an administrator (${e instanceof GrantError ? e.code : 'error'})`)
      // never a silent half-done state: the tick waits in the list, approved later with the administrator's own read (M7)
      const queued = await o.store.mutate((d) => {
        sweep(d, now())
        if (latestOf(d, tick.jellyfinUserId)?.state === 'waiting') return true
        if (d.asks.filter((a) => a.state === 'waiting').length >= MAX_WAITING) return false
        d.asks.push({ id: newAskId(), jellyfinUserId: tick.jellyfinUserId, name: tick.name.slice(0, 120), reason: 'granted', note: null, state: 'waiting', createdAt: iso(), decidedAt: null, decidedBy: null, declineReason: null, granted: null })
        return true
      })
      o.poke()
      return queued ? 'queued' : 'skipped'
    }
  }
}
