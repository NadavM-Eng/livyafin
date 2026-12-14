import { noHover } from '../../lib/media'
import { useEffect, useRef, type MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { primaryButton, type Availability } from '../../api/seerr'
import { useNav } from '../../app/nav'
import { mayTakeInitialFocus } from '../../app/shell'
import { ExpandableButton, FaIcon, MaterialIcon } from '../../ui'
import { useLinkClick } from '../common/links'
import { STATUS_KEY } from '../common/requests/requestText'
import { TrailerButton } from '../common/TrailerButton'
import type { Trailer } from '../common/trailers'
import styles from './DiscoverDetails.module.css'

export type DiscoverButtonsProps = {
  availability: Availability
  /** Someone's request for the title is waiting or approved (a Deleted title then shows Pending, not Request). */
  openRequest?: boolean
  canRequest: boolean
  canCancel: boolean
  trailers: Trailer[]
  onRequest: () => void
  /** Movies: no-op (upstream default); TV: opens the season dialog. */
  onPending?: () => void
  /** Jellyfin page for "Go to"; null -> `onGoToMissing` (toast). */
  goToHref: string | null
  onGoToMissing: () => void
  onCancel: () => void
}

/**
 * Upstream `ExpandableDiscoverButtons`: [Request | Pending | Go to | Delete | Unavailable], a second Request
 * when partially available, Cancel when allowed, then the trailer button (none / play / chooser).
 */
export function DiscoverButtons({
  availability,
  canRequest,
  openRequest = false,
  canCancel,
  trailers,
  onRequest,
  onPending,
  goToHref,
  onGoToMissing,
  onCancel,
}: DiscoverButtonsProps) {
  const { t } = useTranslation()
  const link = useLinkClick()
  const go = useNav()
  const rowRef = useRef<HTMLDivElement>(null)
  // Upstream focuses the button row when the page opens (LaunchedEffect -> HEADER_ROW). Only with a hover
  // pointer (keyboard / remote), and only when nothing else holds focus yet.
  useEffect(() => {
    if (!mayTakeInitialFocus()) return
    if (noHover()) return
    rowRef.current?.querySelector<HTMLElement>('[data-focusable]')?.focus({ preventScroll: true })
  }, [])
  const state = primaryButton(availability, canRequest, openRequest)
  const primary = {
    request: {
      label: t('request'),
      icon: <FaIcon name="download" size={16} />,
    },
    // Request content's words: approved and on its way, or still waiting (a Deleted title asked for again too)
    pending: { label: t(STATUS_KEY[availability === 'PROCESSING' ? 'approved' : 'waiting']), icon: <FaIcon name="clock" size={16} /> },
    goTo: { label: t('go_to'), icon: <FaIcon name="play" size={16} /> },
    deleted: { label: t('delete'), icon: <FaIcon name="video" size={16} /> },
    blocklisted: {
      label: t('unavailable'),
      icon: <FaIcon name="xmark" size={16} />,
    },
  }[state.kind]
  const primaryClick = (e: MouseEvent<HTMLElement>) => {
    if (state.kind === 'goTo' && goToHref) return link(goToHref)(e)
    if (state.kind === 'request') onRequest()
    else if (state.kind === 'pending') onPending?.()
    else if (state.kind === 'goTo' && !goToHref) onGoToMissing()
  }
  return (
    <div ref={rowRef} className={styles.buttons} data-focus-group>
      <ExpandableButton
        iconKind="fa"
        icon={primary.icon}
        label={primary.label}
        labelOnTouch
        disabled={!state.enabled}
        href={state.kind === 'goTo' && goToHref ? goToHref : undefined}
        onClick={primaryClick}
        className={styles.alwaysLabel}
      />
      {state.showPartialRequest && (
        <ExpandableButton iconKind="fa" icon={<FaIcon name="download" size={16} />} label={t('request')} onClick={onRequest} />
      )}
      {canCancel && (
        <ExpandableButton
          icon={<MaterialIcon name="delete" />}
          label={t('cancel')}
          destructive
          onClick={(e) => {
            // Upstream moves focus to the primary button before cancelling.
            const first = (e.currentTarget.parentElement?.querySelector('[data-focusable]') as HTMLElement | null) ?? null
            first?.focus()
            onCancel()
          }}
        />
      )}
      <TrailerButton trailers={trailers} navigate={go.to} />
    </div>
  )
}

