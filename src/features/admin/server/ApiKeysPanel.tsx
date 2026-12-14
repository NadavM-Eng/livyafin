// The Server page's API keys panel (board P-Server): each key masked with Reveal, Copy ("Copied" for 2 s) and Revoke (asked first), and New key, whose token is shown once.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useApiKeys, useCreateApiKey, useRevokeApiKey } from '../api/server'
import { WebButton } from '../../../ui/web/WebButton'
import { Confirm } from '../../../ui/web/Confirm'
import { WebDialog } from '../../../ui/web/WebDialog'
import { FormRow, RowAction } from '../../../ui/web/FormRow'
import { LineIcon } from '../../../ui/web/LineIcon'
import { notice } from '../ui/notices'
import { Panel } from '../ui/Panel'
import { NewKeyDialog } from './NewKeyDialog'
import styles from './Server.module.css'
import { maskKey } from './serverModel'
import { BlockEmpty, BlockError, BlockLoading } from '../ui/BlockStates'

export function ApiKeysPanel() {
  const { t } = useTranslation()
  const keys = useApiKeys()
  const createKey = useCreateApiKey()
  const revokeKey = useRevokeApiKey()
  const [creating, setCreating] = useState(false)
  const [revoking, setRevoking] = useState<{ key: string; app: string } | null>(null)
  const [revealed, setRevealed] = useState<string | null>(null)
  // the key just copied: a small "Copied" bubble under its Copy for 2 s (board S-Server-Libraries)
  const [copied, setCopied] = useState<string | null>(null)
  // a key just created: shown once, with Copy (K-Dialogs "shown once")
  const [newKey, setNewKey] = useState<{ app: string; token: string } | null>(null)

  const copy = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key)
      setCopied(key)
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000)
    } catch {
      notice(t('web_admin_server_copy_failed'), { kind: 'error' })
    }
  }

  return (
    <Panel
      name="api-keys"
      title={t('web_admin_server_api_keys')}
      end={
        <WebButton kind="text" onClick={() => setCreating(true)} className={styles.headAction} data-admin-action="new-key">
          <LineIcon name="plus" />
          {t('web_admin_server_new_key')}
        </WebButton>
      }
    >
      {keys.isError && !keys.data ? (
        <BlockError onRetry={() => void keys.refetch()} />
      ) : !keys.data ? (
        <BlockLoading />
      ) : keys.data.length === 0 ? (
        <BlockEmpty text={t('web_admin_server_no_keys')} />
      ) : (
        <div>
          {keys.data.map((k) => {
            const token = k.AccessToken ?? ''
            const app = k.AppName ?? '–'
            const shown = revealed === token
            return (
              <FormRow key={token} label={app} field="api-key">
                <code className={styles.key} data-admin-key-text>
                  {shown ? token : maskKey(token)}
                </code>
                <RowAction onClick={() => setRevealed(shown ? null : token)} name="reveal">
                  {t(shown ? 'web_admin_server_hide' : 'web_admin_server_reveal')}
                </RowAction>
                <span className={styles.copyWrap}>
                  <RowAction onClick={() => void copy(token)} name="copy">
                    {t('web_admin_server_copy')}
                  </RowAction>
                  {copied === token && (
                    <span className={styles.copied} role="status" data-admin-key-copied>
                      {t('web_admin_server_copied_short')}
                    </span>
                  )}
                </span>
                <RowAction danger onClick={() => setRevoking({ key: token, app })} name="revoke">
                  {t('web_admin_server_revoke')}
                </RowAction>
              </FormRow>
            )
          })}
        </div>
      )}
      <Confirm
        open={revoking != null}
        tone="danger"
        title={t('web_admin_server_revoke_title', { p1: revoking?.app ?? '' })}
        body={t('web_admin_server_revoke_body')}
        confirmLabel={t('web_admin_server_revoke_confirm')}
        onCancel={() => setRevoking(null)}
        onConfirm={() => {
          const key = revoking?.key
          setRevoking(null)
          if (key) revokeKey.mutate(key, { onSuccess: () => notice(t('web_admin_server_revoked')) })
        }}
      />
      <NewKeyDialog
        open={creating}
        busy={createKey.isPending}
        onClose={() => setCreating(false)}
        onCreate={(app) =>
          createKey.mutate(app, {
            onSuccess: (token) => {
              setCreating(false)
              if (token) setNewKey({ app, token })
              else notice(t('web_admin_server_created'))
            },
          })
        }
      />
      <WebDialog
        open={newKey != null}
        onClose={() => setNewKey(null)}
        title={t('web_admin_server_key_for', { p1: newKey?.app ?? '' })}
        icon="info"
        marker="admin-new-key-shown"
        buttons={
          <WebButton kind="primary" onClick={() => setNewKey(null)}>
            {t('web_admin_user_done')}
          </WebButton>
        }
      >
        <p className={styles.dialogText}>{t('web_admin_server_key_once')}</p>
        <div className={styles.keyBox}>
          <code className={styles.keyFull} data-admin-new-key-text>
            {newKey?.token}
          </code>
          <WebButton kind="text" onClick={() => newKey && void copy(newKey.token)} data-admin-new-key-copy>
            <LineIcon name="copy" />
            {t('web_admin_server_copy')}
          </WebButton>
        </div>
        {newKey && copied === newKey.token && (
          <p className={styles.dialogText} role="status">
            {t('web_admin_server_copied')}
          </p>
        )}
      </WebDialog>
    </Panel>
  )
}
