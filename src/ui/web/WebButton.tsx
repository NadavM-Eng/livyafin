// The web kit's one button (default, primary, danger, outline, and the quiet text kinds; 40px high, or 32 / 48; a ring on keyboard focus, a spinner while loading), as a button or a router link. Web pages draw it; TV-look pages keep the TV pills (src/ui/buttons).
import clsx from 'clsx'
import type { CSSProperties, MouseEvent, ReactNode, Ref } from 'react'
import { Link } from 'react-router'
import styles from './WebButton.module.css'
import { useTipProps } from './tipProps'

/** `text`, `textMuted`, `textDanger`: quiet text buttons (no fill, 8px corners), the admin Overview's look. */
export type WebButtonKind = 'default' | 'primary' | 'danger' | 'outline' | 'text' | 'textMuted' | 'textDanger'

export type WebButtonProps = {
  children?: ReactNode
  kind?: WebButtonKind
  onClick?: (e: MouseEvent<HTMLElement>) => void
  /** Renders a router link instead of a button. */
  to?: string
  /** Icon-only: a circle as high as the button; `label` is then the accessible name. */
  icon?: boolean
  /** 40 (default), 32 in notices and pop-up heads, 48 in phone sheets. */
  size?: 32 | 40 | 48
  /** As wide as its container. */
  fullWidth?: boolean
  /** Its pop-up is open: keeps the hover look, and says so (aria-expanded) when it has `aria-haspopup`. */
  open?: boolean
  label?: string
  title?: string
  /** Stays focusable (like the app's Button): sets aria-disabled and swallows clicks. */
  disabled?: boolean
  /** Work in progress: a spinner before the label, aria-busy, and clicks swallowed like `disabled` (not faded). */
  loading?: boolean
  type?: 'button' | 'submit'
  className?: string
  style?: CSSProperties
  ref?: Ref<HTMLElement>
  [key: `data-${string}`]: string | number | boolean | undefined
  /** Extra ARIA state (aria-haspopup, aria-expanded…); `label` stays the name. */
  [key: `aria-${string}`]: string | number | boolean | undefined
}

export function WebButton({
  children,
  kind = 'default',
  onClick,
  to,
  icon,
  size = 40,
  fullWidth,
  open,
  label,
  title,
  disabled,
  loading,
  type = 'button',
  className,
  style,
  ref,
  ...rest
}: WebButtonProps) {
  const tip = useTipProps(title)
  const data = Object.fromEntries(Object.entries(rest).filter(([k]) => k.startsWith('data-') || k.startsWith('aria-')))
  const common = {
    ...data,
    className: clsx(styles.button, styles[kind], icon && styles.icon, size !== 40 && styles[`h${size}`], fullWidth && styles.full, className),
    style,
    // our tooltip where a TipLayer is mounted, else the browser's title, so the hint is never lost
    ...tip,
    'aria-label': label,
    'aria-disabled': disabled || undefined,
    'aria-busy': loading || undefined,
    // a button with a pop-up says whether it is open; otherwise the caller's own aria-expanded (a disclosure) stays
    'aria-expanded': open !== undefined && rest['aria-haspopup'] ? open : (rest['aria-expanded'] as boolean | undefined),
    'data-open': open || undefined,
    'data-focusable': true,
    // lets a container line up text buttons (a panel head ends them on one edge)
    'data-admin-button': kind,
    onClick: (e: MouseEvent<HTMLElement>) => {
      if (disabled || loading) {
        e.preventDefault()
        return
      }
      onClick?.(e)
    },
  }
  const content = loading ? (
    <>
      <svg className={styles.spinner} viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M21 12a9 9 0 0 0-9-9" />
      </svg>
      {!icon && children}
    </>
  ) : (
    children
  )
  if (to != null && !disabled) {
    return (
      <Link {...common} to={to} ref={ref as Ref<HTMLAnchorElement>}>
        {content}
      </Link>
    )
  }
  return (
    <button {...common} type={type} ref={ref as Ref<HTMLButtonElement>}>
      {content}
    </button>
  )
}
