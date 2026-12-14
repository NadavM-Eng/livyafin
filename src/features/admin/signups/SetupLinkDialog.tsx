// "Copy set-up link" on an approved request (board RA-More): makes a new link at once (the previous one stops working), shows it this one time with Copy, and says until when it works.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { LinkResult, SignupRow } from '../../../api/signup'
import { isolate } from '../../../lib/bidi'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import { TextInput } from '../../../ui/web/TextInput'
import { makeSetupLink } from './approval'
import { describeSignupFailure, useApprovalDeps, useRefreshAfterDecision } from './signupQueries'
import form from '../../../ui/web/DialogForm.module.css'
import { FieldError } from '../../../ui/web/FieldError'
import styles from './Signups.module.css'

export function SetupLinkDialog({ row, onClose }: { row: SignupRow | null; onClose: () => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog
      open={!!row}
      onClose={onClose}
      title={row ? t('web_admin_signups_link_title', { p1: isolate(row.username) }) : ''}
      marker="admin-signup-link"
      buttons={
        <WebButton kind="text" onClick={onClose} data-admin-signup-link-done>
          {t('web_admin_signups_link_done')}
        </WebButton>
      }
    >
      {row && <LinkBody key={row.id} row={row} />}
    </WebDialog>
  )
}

function LinkBody({ row }: { row: SignupRow }) {
  const { t, i18n } = useTranslation()
  const deps = useApprovalDeps()
  const refresh = useRefreshAfterDecision()
  const [link, setLink] = useState<LinkResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const started = useRef(false)

  useEffect(() => {
    // once per opening: a second call would make another link and end this one
    if (started.current) return
    started.current = true
    makeSetupLink(deps, row, Date.now())
      .then(setLink, (e: unknown) => setError(t('web_admin_signups_link_failed', { p1: describeSignupFailure(e) })))
      .finally(() => void refresh())
  }, [deps, row, refresh, t])

  if (error) {
    return (
      <FieldError data-admin-signup-error>{error}</FieldError>
    )
  }
  if (!link) return <p className={form.help}>{t('web_admin_signups_link_making')}</p>
  const until = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' }).format(Date.parse(link.oneTimeExpiresAt))
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link.url)
      setCopied(true)
    } catch {
      document.querySelector<HTMLInputElement>('[data-admin-signup-link-url] input, input[data-admin-signup-link-url]')?.select()
    }
  }
  return (
    <>
      <p className={form.help}>{t('web_admin_signups_link_body', { p1: until })}</p>
      <div className={styles.linkRow} data-admin-signup-link-url>
        <TextInput value={link.url} onChange={() => undefined} readOnly mono width="full" label={t('web_admin_signups_link_field')} name="setup-link" />
        <WebButton kind="primary" onClick={() => void copy()} data-admin-signup-link-copy>
          {t(copied ? 'web_admin_signups_link_copied' : 'web_admin_signups_link_copy')}
        </WebButton>
      </div>
    </>
  )
}
