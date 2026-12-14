// The problem line of a web form's field, with the warning sign every form error line has (owner, d22), said at once.
import type { ReactNode } from 'react'
import styles from './DialogForm.module.css'
import { LineIcon } from './LineIcon'

export function FieldError({ children, id, ...rest }: { children: ReactNode; id?: string; [key: `data-${string}`]: string | boolean | undefined }) {
  return (
    <span className={styles.error} role="alert" id={id} {...rest}>
      <LineIcon name="warn" size={18} />
      {children}
    </span>
  )
}
