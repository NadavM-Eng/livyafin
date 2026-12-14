// A labelled drop-down of the editor: the web kit's Select in a Field, with a "nothing chosen" entry and the current value kept when the list does not know it.
import { Field } from '../../ui/web/Field'
import { Select } from '../../ui/web/Select'

export interface SelectOption {
  value: string
  label: string
}

export function SelectField({
  label,
  value,
  options,
  onChange,
  emptyLabel,
  className,
  hideLabel,
}: {
  label: string
  value: string
  options: readonly SelectOption[]
  onChange: (value: string) => void
  /** Label of the "nothing chosen" entry; leave out when a value is always required. */
  emptyLabel?: string
  className?: string
  /** Keep the label for screen readers only (rows where the neighbouring fields have none). */
  hideLabel?: boolean
}) {
  const known = options.some((o) => o.value === value)
  const all = [...(emptyLabel != null ? [{ value: '', label: emptyLabel }] : []), ...(!known && value !== '' ? [{ value, label: value }] : []), ...options]
  // as wide as the editor's cell
  const select = <Select label={label} value={value} options={all} onChange={onChange} style={{ maxWidth: '100%' }} />
  if (hideLabel) return <div className={className}>{select}</div>
  return (
    <Field as="div" label={label} className={className}>
      {select}
    </Field>
  )
}
