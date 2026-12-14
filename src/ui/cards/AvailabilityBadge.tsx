// The small round mark of a title's or a season's availability in Seerr (upstream PendingIndicator, PartiallyAvailableIndicator, AvailableIndicator): a bell while asked for, a bar when partly there, a check when there; nothing otherwise.
import clsx from 'clsx'
import { FaIcon } from '../icons/FaIcon'
import styles from './AvailabilityBadge.module.css'

/** The bell (asked for), the bar (partly there) or the check (there). */
export type AvailabilityMark = 'asked' | 'partly' | 'there'

/** `className` places it (the card puts it in its corner); `label` names it for screen readers. */
export function AvailabilityBadge({ availability, label, className }: { availability?: AvailabilityMark | null; label?: string; className?: string }) {
  switch (availability) {
    case 'asked':
      return (
        <span className={clsx(styles.badge, styles.pending, className)} role="img" aria-label={label}>
          <FaIcon name="bell" size={10} />
        </span>
      )
    case 'partly':
      return (
        <span className={clsx(styles.badge, styles.available, className)} role="img" aria-label={label}>
          <span className={styles.bar} />
        </span>
      )
    case 'there':
      return (
        <span className={clsx(styles.badge, styles.available, className)} role="img" aria-label={label}>
          <FaIcon name="check" size={10} />
        </span>
      )
    default:
      return null
  }
}
