// One user's Library access panel (board P-User): all libraries or chosen ones, Live TV channels and devices (each chosen in a dialog).
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useStatsLibraries } from '../api/statsQueries'
import { useChannels, useUserDevices } from '../api/users'
import { draftPart } from '../api/useDraft'
import { CheckList } from '../../../ui/web/CheckList'
import { FieldRows } from '../ui/FieldRows'
import { FormRow, RowAction, RowValue } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { ChooseDialog } from './UserDialogs'
import styles from './Users.module.css'
import { normaliseId } from '../api/ids'
import { ALL_DEVICES_FIELDS, ALL_FOLDERS_FIELDS, type PolicyDraft } from './userFields'

export function UserLibraryAccessPanel({ draft, userId, name }: { draft: PolicyDraft; userId: string; name: string }) {
  const { t } = useTranslation()
  const policy = draftPart(draft, 'policy')
  const libraries = useStatsLibraries()
  const channels = useChannels()
  const devices = useUserDevices(userId)
  const [choosing, setChoosing] = useState<null | 'channels' | 'devices'>(null)
  const pol = policy.value
  const libs = libraries.data ?? []
  const enabledFolders = (pol.EnabledFolders ?? []).map((f) => normaliseId(f) ?? f)
  const channelText = pol.EnableAllChannels ? t('web_admin_user_channels_all') : (pol.EnabledChannels?.length ?? 0) > 0 ? t('web_admin_user_channels_some', { count: pol.EnabledChannels?.length ?? 0 }) : t('web_admin_user_channels_none')
  return (
    <Panel name="library-access" title={t('web_admin_user_library_access')}>
      <div>
        <FieldRows fields={ALL_FOLDERS_FIELDS} draft={draft} />
        {!pol.EnableAllFolders && (
          <CheckList
            items={libs.map((l) => ({ value: l.id, label: l.name }))}
            value={enabledFolders}
            onChange={(x) => policy.set('EnabledFolders', x)}
            label={t('web_admin_user_libraries')}
            className={styles.checks}
          />
        )}
        <FormRow label={t('web_admin_user_channels')} changed={policy.changed('EnableAllChannels') || policy.changed('EnabledChannels')} field="channels">
          <RowValue>{channelText}</RowValue>
          <RowAction onClick={() => setChoosing('channels')} name="channels">
            {t('web_admin_user_choose')}
          </RowAction>
        </FormRow>
        <FieldRows fields={ALL_DEVICES_FIELDS} draft={draft} />
        {!pol.EnableAllDevices && (
          <FormRow label={t('web_admin_user_devices_some', { count: pol.EnabledDevices?.length ?? 0 })} indent changed={policy.changed('EnabledDevices')} field="EnabledDevices">
            <RowAction onClick={() => setChoosing('devices')} name="devices">
              {t('web_admin_user_choose')}
            </RowAction>
          </FormRow>
        )}
      </div>
      <ChooseDialog
        open={choosing === 'channels'}
        title={t('web_admin_user_choose_channels', { p1: name })}
        allLabel={t('web_admin_user_channels_all')}
        searchLabel={t('web_admin_user_search_channels')}
        all={pol.EnableAllChannels === true}
        items={(channels.data ?? []).map((c) => ({ value: normaliseId(c.Id) ?? '', label: c.Name ?? '' }))}
        chosen={(pol.EnabledChannels ?? []).map((c) => normaliseId(c) ?? c)}
        empty={t('web_admin_user_no_channels')}
        onClose={() => setChoosing(null)}
        onDone={(all, chosen) => {
          policy.set('EnableAllChannels', all)
          policy.set('EnabledChannels', all ? [] : chosen)
          setChoosing(null)
        }}
      />
      <ChooseDialog
        open={choosing === 'devices'}
        title={t('web_admin_user_choose_devices', { p1: name })}
        all={false}
        items={(devices.data ?? []).map((d) => ({ value: d.Id ?? '', label: d.Name ?? '', detail: d.AppName ?? undefined }))}
        chosen={pol.EnabledDevices ?? []}
        intro={t('web_admin_user_devices_intro', { p1: name })}
        empty={t('web_admin_user_no_devices', { p1: name })}
        onClose={() => setChoosing(null)}
        onDone={(_, chosen) => {
          policy.set('EnabledDevices', chosen)
          setChoosing(null)
        }}
      />
    </Panel>
  )
}
