// The Calendar's modal: the web kit's dialog (a sheet along the bottom on phones) with the Calendar's own tokens, for its details and its phone filter sheet.
import clsx from 'clsx'
import type { ReactNode } from 'react'
import cal from '../../ui/webLook/webLook.module.css'
import { WebDialog } from '../../ui/web/WebDialog'

export type CalModalProps = {
  open: boolean
  onClose: () => void
  label: string
  className?: string
  children: ReactNode
  'data-calendar-popup'?: string
}

export function CalModal({ open, onClose, label, className, children, ...rest }: CalModalProps) {
  return (
    <WebDialog open={open} onClose={onClose} label={label} size="wide" className={clsx(cal.cal, className)}>
      <div data-calendar-popup={rest['data-calendar-popup']}>{children}</div>
    </WebDialog>
  )
}
