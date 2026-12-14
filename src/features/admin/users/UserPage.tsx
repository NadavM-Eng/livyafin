// One user's admin page (design D, board P-User): four tiles, then Profile, Playback and Content limits beside Permissions, Library access and Sign-in, all on one draft with the Save/Discard bar; password, picture and delete act at once, each asking first where it matters.
import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { nav } from '../../../app/nav'
import { useApi, useSession } from '../../../api/session'
import { httpStatus } from '../../../lib/errors'
import { useNow } from '../../../lib/useNow'
import { normaliseId } from '../api/ids'
import { draftPart, useDraft } from '../api/useDraft'
import { useDraftSave } from '../api/useDraftSave'
import { saveUser, useDeleteUser, useRemoveUserPicture, useUploadUserPicture, useUser, useUserDevices, usersKeys } from '../api/users'
import { PersonSettingsPanel } from '../settingsDefaults/PersonSettingsPanel'
import { isForbiddenError } from '../shell/gate'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { adminWhen } from '../ui/adminWhen'
import { AdminForbidden } from '../ui/AdminForbidden'
import { BlockError, BlockLoading } from '../ui/BlockStates'
import { DangerStrip } from '../ui/DangerStrip'
import { notice } from '../ui/notices'
import { DashPage, PageBar } from '../ui/PageBar'
import { PanelColumns, PanelNote } from '../ui/Panel'
import { SaveBar } from '../ui/SaveBar'
import { passwordState, usePasswordReported } from './passwordState'
import { PictureDialog } from './PictureDialog'
import { UserLibraryAccessPanel } from './UserLibraryAccessPanel'
import { UserLimitsPanel } from './UserLimitsPanel'
import { UserPermissionsPanel } from './UserPermissionsPanel'
import { UserPlaybackPanel } from './UserPlaybackPanel'
import { userChangeNames } from './userPolicy'
import { UserProfilePanel } from './UserProfilePanel'
import { UserRecentPanel } from './UserRecentPanel'
import { UserSignInPanel } from './UserSignInPanel'
import { sameUser, type UserDraftValue } from './usersModel'
import { UserTiles } from './UserTiles'

export default function UserPage() {
  const { t, i18n } = useTranslation()
  const passwordKnown = usePasswordReported()
  const params = useParams()
  const userId = normaliseId(params.userId) ?? ''
  const api = useApi()
  const me = useSession()?.user.id
  const qc = useQueryClient()
  const navigate = useNavigate()
  const user = useUser(userId)
  const devices = useUserDevices(userId)
  const upload = useUploadUserPicture(userId)
  const removePicture = useRemoveUserPicture(userId)
  const del = useDeleteUser()
  const now = useNow(30_000)
  const [dialog, setDialog] = useState<null | 'picture' | 'removePicture' | 'delete'>(null)

  const serverValue = useMemo((): UserDraftValue | undefined => {
    const u = user.data
    if (!u?.Policy) return undefined
    return { name: u.Name ?? '', policy: u.Policy }
  }, [user.data])
  const draft = useDraft<UserDraftValue>(serverValue)
  const { saving, error: saveError, save: saveDraft } = useDraftSave(draft)
  const self = sameUser(me, userId)
  const name = user.data?.Name ?? ''

  if (user.isError && !user.data) {
    const status = httpStatus(user.error)
    return (
      <DashPage name="user">
        <PageBar title={t('web_admin_users_title')} parent={{ label: t('web_admin_users_title'), to: nav.admin.users() }} />
        {isForbiddenError(user.error) ? (
          <AdminForbidden />
        ) : status === 404 || status === 400 ? (
          <PanelNote>{t('web_admin_user_not_found')}</PanelNote>
        ) : (
          <BlockError onRetry={() => void user.refetch()} />
        )}
      </DashPage>
    )
  }
  if (!user.data || !serverValue) {
    return (
      <DashPage name="user">
        <PageBar title="…" parent={{ label: t('web_admin_users_title'), to: nav.admin.users() }} />
        <BlockLoading />
      </DashPage>
    )
  }

  const v = draft.value
  const policy = draftPart(draft, 'policy')
  const changedKeys = new Set(draft.changes.map((c) => String(c.path[0] === 'policy' ? c.path[1] : c.path[0])))
  const lastSeen = user.data.LastActivityDate
  // Jellyfin 12 says "has a password" for every account (security review 14 J2): there the page claims nothing
  const password = passwordState(user.data.HasPassword, passwordKnown)
  const sub = [
    lastSeen ? t('web_admin_user_last_seen', { p1: adminWhen(Date.parse(lastSeen), now, i18n.language, true) }) : null,
    devices.data ? t('web_admin_user_devices', { count: devices.data.length }) : null,
    password === 'unknown' ? null : t(password === 'set' ? 'web_admin_user_with_password' : 'web_admin_user_without_password'),
  ]
    .filter(Boolean)
    .join(' · ')

  const save = () =>
    saveDraft(async () => {
      const policyChanges = draft.changes.filter((c) => c.path[0] === 'policy').map((c) => ({ path: c.path.slice(1), value: c.value }))
      const newName = draft.changes.some((c) => c.path[0] === 'name') ? v.name.trim() : null
      await saveUser(api, user.data!.Id ?? userId, policyChanges, newName || null)
      await Promise.all([qc.invalidateQueries({ queryKey: usersKeys.one(userId) }), qc.invalidateQueries({ queryKey: usersKeys.list() })])
    }, t('web_admin_user_saved'))

  return (
    <DashPage name="user">
      <PageBar
        title={name}
        parent={{ label: t('web_admin_users_title'), to: nav.admin.users() }}
        sub={sub}
        end={
          <>
            {user.data.PrimaryImageTag && (
              <WebButton kind="textDanger" onClick={() => setDialog('removePicture')} disabled={removePicture.isPending} data-admin-action="remove-picture">
                {t('web_admin_user_remove_picture')}
              </WebButton>
            )}
            <WebButton kind="text" onClick={() => setDialog('picture')} disabled={upload.isPending} data-admin-action="upload-picture">
              {t('web_admin_user_upload')}
            </WebButton>
          </>
        }
      />

      <UserTiles userId={userId} policy={v.policy} />

      <PanelColumns
        start={
          <>
            <UserProfilePanel name={v.name} onName={(x) => draft.set(['name'], x)} nameChanged={changedKeys.has('name')} draft={draft} self={self} />
            <UserPlaybackPanel draft={draft} />
            <UserLimitsPanel policy={policy} name={name} />
          </>
        }
        end={
          <>
            <PersonSettingsPanel userId={userId} />
            <UserRecentPanel userId={userId} />
            <UserPermissionsPanel draft={draft} userId={userId} name={name} self={self} />
            <UserLibraryAccessPanel draft={draft} userId={userId} name={name} />
            <UserSignInPanel draft={draft} user={user.data} userId={userId} name={name} />
          </>
        }
      />

      <DangerStrip
        name="delete-user"
        title={t('web_admin_user_delete_title', { p1: name })}
        body={t('web_admin_user_delete_confirm_body')}
        action={t('web_admin_user_delete_action', { p1: name })}
        onAction={() => setDialog('delete')}
        disabled={self}
        disabledReason={t('web_admin_user_self_body')}
      />

      <SaveBar busy={saving} error={saveError} dirty={draft.dirty} changeCount={changedKeys.size} names={userChangeNames(changedKeys, t)} invalidCount={v.name.trim() === '' ? 1 : 0} onSave={() => void save()} onDiscard={draft.reset} blocker={draft.blocker} />

      <Confirm
        open={dialog === 'removePicture'}
        tone="danger"
        title={t('web_admin_user_remove_picture_title', { p1: name })}
        body={t('web_admin_user_remove_picture_body')}
        confirmLabel={t('web_admin_user_remove_picture')}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          removePicture.mutate(undefined, { onSuccess: () => notice(t('web_admin_user_picture_removed')) })
        }}
      />
      <Confirm
        open={dialog === 'delete'}
        tone="danger"
        title={t('web_admin_user_delete_confirm_title', { p1: name })}
        body={t('web_admin_user_delete_confirm_body')}
        confirmLabel={t('web_admin_user_delete_confirm')}
        typedConfirm={{ phrase: name, label: t('web_admin_user_delete_type', { p1: name }) }}
        onCancel={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null)
          del.mutate(user.data!.Id ?? userId, {
            onSuccess: () => {
              draft.reset()
              notice(t('web_admin_user_deleted', { p1: name }))
              navigate(nav.admin.users(), { replace: true })
            },
          })
        }}
      />
      <PictureDialog
        open={dialog === 'picture'}
        name={name}
        busy={upload.isPending}
        onClose={() => setDialog(null)}
        onSave={(picture) =>
          upload.mutate(picture, {
            onSuccess: () => {
              setDialog(null)
              notice(t('web_admin_user_picture_uploaded'))
            },
          })
        }
      />
    </DashPage>
  )
}
