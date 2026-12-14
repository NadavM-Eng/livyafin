// The cast and crew list of the editor: one row per person (name, kind, role) with Add and Remove.
import { useTranslation } from 'react-i18next'
import { MaterialIcon } from '../../ui'
import styles from './ItemEdit.module.css'
import { PERSON_KINDS, type PersonDraft } from './metadataModel'
import { SelectField } from './SelectField'
import { WebButton } from '../../ui/web/WebButton'
import { TextInput } from '../../ui/web/TextInput'

export function PeopleField({ people, onChange }: { people: PersonDraft[]; onChange: (people: PersonDraft[]) => void }) {
  const { t } = useTranslation()
  const set = (i: number, patch: Partial<PersonDraft>) => onChange(people.map((p, n) => (n === i ? { ...p, ...patch } : p)))
  const kinds = PERSON_KINDS.map((k) => ({ value: k, label: t(`web_item_edit_person_${k}`, { defaultValue: k }) }))
  return (
    <div className={styles.field}>
      <span className={styles.label}>{t('web_item_edit_people')}</span>
      {people.map((p, i) => (
        <div key={i} className={styles.person}>
          <TextInput label={t('web_item_edit_person_name')} value={p.name} onChange={(name) => set(i, { name })} width="full" />
          <SelectField hideLabel label={t('web_item_edit_person_kind')} value={p.type} options={kinds} onChange={(v) => set(i, { type: v as PersonDraft['type'] })} />
          <TextInput label={t('web_item_edit_person_role')} value={p.role} onChange={(role) => set(i, { role })} width="full" />
          <WebButton kind="text" label={t('web_item_edit_remove', { p1: p.name })} onClick={() => onChange(people.filter((_, n) => n !== i))} icon>
            <MaterialIcon name="close" size={20} />
          </WebButton>
        </div>
      ))}
      <div>
        <WebButton kind="default" onClick={() => onChange([...people, { name: '', type: 'Actor', role: '' }])}>{t('web_item_edit_add_person')}</WebButton>
      </div>
    </div>
  )
}
