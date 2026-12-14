// One field of a web form (the kit's, from the admin sheet K-Dialogs): its label, the control, then its help line or its problem.
import type { ReactNode } from 'react'
import { FieldError } from './FieldError'
import styles from './DialogForm.module.css'

/** What a field hands its own control: one rule for every form (the problem, else the help, describes it). */
export type FieldWiring = { id: string; 'aria-invalid': true | undefined; 'aria-describedby': string | undefined; 'data-focusable': true }

type FieldProps = {
  label: ReactNode
  help?: ReactNode
  error?: ReactNode
  className?: string
} & (
  | {
      /** `label` (default) makes a click on the caption reach the one control; `div` for a field with several controls. */
      as?: 'label' | 'div'
      id?: undefined
      children: ReactNode
    }
  | {
      /** The control's id, for a field whose own input carries every attribute (sign-in, sign-up, password forms): it gets the
       * wiring, and sits in the field's 40-high frame; the problem or help is `${id}-note`. */
      id: string
      as?: undefined
      children: (wiring: FieldWiring) => ReactNode
    }
)

export function Field(props: FieldProps) {
  const { label, help, error, className } = props
  const cls = className ? `${styles.field} ${className}` : styles.field
  if (props.id === undefined) {
    const Tag = props.as ?? 'label'
    return (
      <Tag className={cls}>
        <span className={styles.label}>{label}</span>
        {props.children}
        {error ? <FieldError>{error}</FieldError> : help ? <span className={styles.help}>{help}</span> : null}
      </Tag>
    )
  }
  const { id, children } = props
  const note = error || help ? `${id}-note` : undefined
  return (
    <div className={cls}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <span className={styles.frame} data-invalid={error ? '' : undefined}>
        {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note, 'data-focusable': true })}
      </span>
      {error ? (
        <FieldError id={`${id}-note`}>{error}</FieldError>
      ) : help ? (
        <span className={styles.help} id={`${id}-note`}>
          {help}
        </span>
      ) : null}
    </div>
  )
}
