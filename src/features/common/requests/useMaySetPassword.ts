// Whether "Set a password" may be offered to this person on the can't-request screen: never on a shared account (Jellyfin refuses it its own changes), and never on Jellyfin 12, where a password does not change our server's answer.
import { mayEditOwnAccount } from '../../../api/account'
import { useSession } from '../../../api/session'
import { serverHidesPasswordState } from '../../../lib/serverVersion'

export function useMaySetPassword(): boolean {
  const session = useSession()
  // On 12 our server refuses an account only for the administrator's switch "Can change their own name and password"
  // (security review 14, J1); on 10.11 also for having no password, which a password fixes.
  return mayEditOwnAccount(session?.userDto) && !serverHidesPasswordState(session?.server.version)
}
