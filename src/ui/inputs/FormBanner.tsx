// The problem line of a form, above its buttons: a warning sign and what went wrong, said at once (role alert).
import type { HTMLAttributes, ReactNode } from 'react'
import f from './formFields.module.css'
import { LineIcon } from '../web/LineIcon'

/** Other attributes (a data-* marker) go on the box. */
export function FormBanner({ children, ...rest }: { children: ReactNode } & HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={f.banner} role="alert" {...rest}>
      <LineIcon name="warn" size={18} className={f.bannerIcon} />
      {children}
    </div>
  )
}
