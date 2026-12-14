// One user's Content limits panel (board P-User): the highest parental rating, unrated kinds to block, allowed and blocked tags, and the hours the person may watch (Add hours asks for a day and times).
import type { AccessSchedule, UnratedItem, UserPolicy } from '@jellyfin/sdk/lib/generated-client/models'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParentalRatings } from '../api/users'
import type { DraftPart } from '../api/useDraft'
import { CheckList } from '../../../ui/web/CheckList'
import { FormRow, RowAction, RowValue } from '../../../ui/web/FormRow'
import { Panel } from '../ui/Panel'
import { RemovableChip } from '../../../ui/web/RemovableChip'
import { Select } from '../../../ui/web/Select'
import { TagRow } from '../ui/TagRow'
import { hoursText } from '../../../ui/web/timeText'
import { AddHoursDialog } from './UserDialogs'
import styles from './Users.module.css'
import { ratingOptions, UNRATED } from './userPolicy'
import { dayName } from './usersModel'

export function UserLimitsPanel({ policy, name }: { policy: DraftPart<UserPolicy>; name: string }) {
  const { t, i18n } = useTranslation()
  const ratings = useParentalRatings()
  const [adding, setAdding] = useState(false)
  const pol = policy.value
  const schedules = pol.AccessSchedules ?? []
  const tagRow = (k: 'AllowedTags' | 'BlockedTags', labelKey: string) => (
    <FormRow label={t(labelKey)} changed={policy.changed(k)} field={k}>
      <TagRow value={pol[k] ?? []} onChange={(x) => policy.set(k, x)} label={t(labelKey)} noneLabel={t('web_admin_user_tags_none')} addLabel={t('web_admin_user_add_tag')} removeLabel={(tag) => t('web_admin_user_remove_tag', { p1: tag })} />
    </FormRow>
  )
  return (
    <Panel name="limits" title={t('web_admin_user_limits')}>
      <div>
        <FormRow label={t('web_admin_user_max_rating')} changed={policy.changed('MaxParentalRating')} field="MaxParentalRating">
          <Select
            value={pol.MaxParentalRating == null ? '' : String(pol.MaxParentalRating)}
            onChange={(x) => policy.set('MaxParentalRating', x === '' ? null : Number(x))}
            options={ratingOptions(ratings.data, pol.MaxParentalRating, t('web_admin_user_no_limit'))}
            label={t('web_admin_user_max_rating')}
            width={260}
          />
        </FormRow>
        <FormRow label={t('web_admin_user_block_unrated')} changed={policy.changed('BlockUnratedItems')} field="BlockUnratedItems" />
        <CheckList
          items={UNRATED.map((u) => ({ value: u, label: t(`web_admin_user_unrated_${u}`) }))}
          value={pol.BlockUnratedItems ?? []}
          onChange={(x) => policy.set('BlockUnratedItems', x as UnratedItem[])}
          label={t('web_admin_user_block_unrated')}
          className={styles.checks}
        />
        {tagRow('AllowedTags', 'web_admin_user_allowed_tags')}
        {tagRow('BlockedTags', 'web_admin_user_blocked_tags')}
        <FormRow label={t('web_admin_user_schedule')} changed={policy.changed('AccessSchedules')} field="AccessSchedules">
          {schedules.length === 0 ? (
            <RowValue>{t('web_admin_user_schedule_any')}</RowValue>
          ) : (
            <span className={styles.chips}>
              {schedules.map((sc, i) => {
                const text = `${dayName(t, sc.DayOfWeek, i18n.language)} ${hoursText(sc.StartHour ?? 0)}–${hoursText(sc.EndHour ?? 24)}`
                return (
                  <RemovableChip
                    key={`${sc.DayOfWeek}-${sc.StartHour}-${sc.EndHour}-${i}`}
                    label={text}
                    removeLabel={t('web_admin_user_schedule_remove_one', { p1: text })}
                    onRemove={() => policy.set('AccessSchedules', schedules.filter((_, j) => j !== i))}
                    marker="schedule"
                  />
                )
              })}
            </span>
          )}
          <RowAction onClick={() => setAdding(true)} name="schedule">
            {t('web_admin_user_add_hours')}
          </RowAction>
        </FormRow>
      </div>
      <AddHoursDialog
        open={adding}
        name={name}
        onClose={() => setAdding(false)}
        onAdd={(entry: AccessSchedule) => {
          policy.set('AccessSchedules', [...schedules, entry])
          setAdding(false)
        }}
      />
    </Panel>
  )
}
