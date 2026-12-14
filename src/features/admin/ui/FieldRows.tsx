// The rows of a settings field list: each field as the kit's switch row, or a form row with a number field, a text field or a drop-down, bound to the page's draft (unsaved dot, problems, help).
import { useTranslation } from 'react-i18next'
import type { DraftEdits } from '../api/useDraft'
import { FormRow, SwitchRow } from '../../../ui/web/FormRow'
import { NumberField } from '../../../ui/web/NumberField'
import { Select } from '../../../ui/web/Select'
import { TextInput } from '../../../ui/web/TextInput'
import { fieldChanged, fieldKey, fieldProblem, valueAt, type Field, type FieldProblem } from './fieldList'

export function FieldRows<T extends object>({ fields, draft, problems = [] }: { fields: readonly Field[]; draft: DraftEdits<T>; problems?: readonly FieldProblem[] }) {
  const { t } = useTranslation()
  return fields.map((f) => {
    const key = fieldKey(f)
    const v = valueAt(draft.value, f.path)
    const set = (x: unknown) => draft.set(f.path, x)
    const changed = fieldChanged(draft.changes, f.path)
    const label = t(f.label)
    const { error, invalid } = fieldProblem(problems, key)
    // an error takes the help line's place
    const help = f.help && !error ? t(f.help === true ? `${f.label}_help` : f.help) : undefined
    switch (f.kind) {
      case 'switch':
        return <SwitchRow key={key} label={label} help={help} checked={f.defaultOn ? v !== false : !!v} onChange={set} changed={changed} field={key} indent={f.indent} disabled={f.disabled} />
      case 'number':
        return (
          <FormRow key={key} label={label} help={help} error={error} changed={changed} field={key}>
            <NumberField value={(v as number | undefined) ?? null} onChange={(n) => set(n ?? (f.empty === 'min' ? f.min : 0))} label={label} min={f.min} max={f.max} integer unit={f.unitKey ? t(f.unitKey) : f.unit} invalid={invalid} placeholder={f.placeholder} />
          </FormRow>
        )
      case 'text':
        return (
          <FormRow key={key} label={label} help={help} error={error} changed={changed} field={key}>
            <TextInput value={(v as string | undefined) ?? ''} onChange={set} label={label} width={f.width} maxLength={f.maxLength} placeholder={f.placeholder} />
          </FormRow>
        )
      case 'select':
        return (
          <FormRow key={key} label={label} help={help} error={error} changed={changed} field={key}>
            <Select value={(v as string | undefined) ?? f.fallback} onChange={(x) => set(f.emptyIsNull && x === '' ? null : x)} options={'choices' in f ? f.choices : f.options.map((o) => ({ value: o, label: t(`${f.optionLabel}${o}`) }))} label={label} width={f.width} name={f.name} />
          </FormRow>
        )
    }
  })
}
