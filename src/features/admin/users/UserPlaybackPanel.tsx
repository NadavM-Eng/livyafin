// One user's Playback panel (board P-User): playback and converting, the remote streaming limit, SyncPlay and remote control.
import { useTranslation } from 'react-i18next'
import { draftPart } from '../api/useDraft'
import { FieldRows } from '../ui/FieldRows'
import { FormRow } from '../../../ui/web/FormRow'
import { NumberField } from '../../../ui/web/NumberField'
import { Panel } from '../ui/Panel'
import { PLAYBACK_FIELDS, SHARING_FIELDS, type PolicyDraft } from './userFields'
import { bitsToMbit, mbitToBits } from './usersModel'

export function UserPlaybackPanel({ draft }: { draft: PolicyDraft }) {
  const { t } = useTranslation()
  const policy = draftPart(draft, 'policy')
  const pol = policy.value
  return (
    <Panel name="playback" title={t('web_admin_user_playback')}>
      <div>
        <FieldRows fields={PLAYBACK_FIELDS} draft={draft} />
        <FormRow label={t('web_admin_user_bitrate')} changed={policy.changed('RemoteClientBitrateLimit')} field="RemoteClientBitrateLimit">
          <NumberField
            value={bitsToMbit(pol.RemoteClientBitrateLimit)}
            onChange={(n) => policy.set('RemoteClientBitrateLimit', mbitToBits(n))}
            label={t('web_admin_user_bitrate')}
            min={0}
            max={1000}
            unit={t('web_admin_user_mbit')}
            placeholder={t('web_admin_user_bitrate_none')}
          />
        </FormRow>
        <FieldRows fields={SHARING_FIELDS} draft={draft} />
      </div>
    </Panel>
  )
}
