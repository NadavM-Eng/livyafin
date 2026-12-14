// What opens over the sign-in screen: a person's menu, the Quick Connect dialog, a saved person's PIN pad and the profile protection dialog.
import { useQueryClient } from '@tanstack/react-query'
import { quickConnectEnabledKey } from '../../api/hooks/useQuickConnectEnabled'
import type { SavedServer, SavedUser } from '../../api/session'
import { ContextMenu, type DialogEntry, type MenuAt } from '../../ui'
import { PinEntryDialog } from './PinEntryDialog'
import { ProfileProtectionDialog } from './ProfileProtectionDialog'
import { QuickConnectDialog } from './QuickConnectDialog'
import type { SignInRoute } from './useSignInRoute'

export type SignInDialogsProps = {
  server: SavedServer
  route: SignInRoute
  /** A person's menu: at the pointer or dropped from the "more" button, or (point null, after a finger) as a dialog. */
  menu: { title: string; items: DialogEntry[]; point: MenuAt | null } | null
  onMenuClose: () => void
  protectUser: SavedUser | null
  onProtectClose: () => void
  /** The PIN matched: open this saved person's session (the PIN pad waits for it). */
  onPinMatch: (user: SavedUser) => Promise<void>
}

export function SignInDialogs({ server, route, menu, onMenuClose, protectUser, onProtectClose, onPinMatch }: SignInDialogsProps) {
  const queryClient = useQueryClient()
  const pinUser = route.pinUser
  return (
    <>
      {menu && <ContextMenu open title={menu.title} items={menu.items} point={menu.point} onClose={onMenuClose} />}
      {route.quickConnectOpen && (
        <QuickConnectDialog
          server={server}
          onClose={route.closeLogin}
          onSuccess={route.finish}
          onUsePassword={() => route.openPanel('')}
          onQuickConnectRejected={() => queryClient.setQueryData(quickConnectEnabledKey(server.id), false)}
        />
      )}
      {pinUser && (
        <PinEntryDialog
          pin={pinUser.pin ?? ''}
          onMatch={() => onPinMatch(pinUser)}
          onServerAuth={() => route.openPanel(pinUser.name ?? '')}
          onClose={route.closeLogin}
        />
      )}
      {protectUser && (
        <ProfileProtectionDialog user={protectUser} verifyPin onClose={onProtectClose} onServerAuth={() => route.openPanel(protectUser.name ?? '')} />
      )}
    </>
  )
}
