// The session buttons on the progress line (Pause or Resume, Stop which asks first, Send a message in a small dialog), 32px icons with a larger touch area; a button the session cannot take is disabled, and your own session only gets the message button.
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { notice } from '../ui/notices'
import { Confirm } from '../../../ui/web/Confirm'
import { usePlaystateCommand, useSendSessionMessage } from '../api/serverActions'
import { WebButton } from '../../../ui/web/WebButton'
import { LineIcon, type LineIconName } from '../../../ui/web/LineIcon'
import dialogStyles from './MessageDialog.module.css'
import styles from './Overview.module.css'
import { WebDialog } from '../../../ui/web/WebDialog'

export type SessionActionsProps = {
  sessionId: string
  /** Idle sessions have only the message button. */
  playing: boolean
  paused?: boolean
  /** The session takes remote control (play state) commands. */
  remote: boolean
  /** The session can show a message (`DisplayMessage`). */
  canMessage: boolean
  /** This browser's own session: stopping or pausing yourself makes no sense, so only Message stays. */
  own: boolean
  /** What is playing, for the Stop confirmation. */
  title?: string
  user: string
  /** The device and app, said in the Stop and Message dialogs. */
  device?: string
  client?: string
  /** The server converts this stream (Stop also ends that). */
  transcoding?: boolean
}

/** The longest message the field takes. */
export const MESSAGE_MAX_CHARS = 500

/** How long a message stays on the device's screen. */
const MESSAGE_TIMEOUT_MS = 10_000

export function SessionActions({ sessionId, playing, paused = false, remote, canMessage, own, title = '', user, device = '', client = '', transcoding = false }: SessionActionsProps) {
  const { t } = useTranslation()
  const playstate = usePlaystateCommand()
  const sendMessage = useSendSessionMessage()
  const [stopping, setStopping] = useState(false)
  const [composing, setComposing] = useState(false)
  const [text, setText] = useState('')
  const control = playing && !own
  const unsupported = t('web_admin_overview_action_unsupported')

  const send = () => {
    const body = text.trim().slice(0, MESSAGE_MAX_CHARS)
    if (!body) return
    sendMessage.mutate(
      { sessionId, text: body, timeoutMs: MESSAGE_TIMEOUT_MS },
      { onSuccess: () => notice(t('web_admin_overview_message_sent')) },
    )
    setComposing(false)
    setText('')
  }

  const button = (action: string, icon: LineIconName, label: string, disabled: boolean, onClick: () => void) => (
    <button
      type="button"
      className={styles.iconButton}
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-tip={disabled ? unsupported : label}
      onClick={() => {
        if (!disabled) onClick()
      }}
      data-focusable
      data-admin-session-action={action}
    >
      <LineIcon name={icon} />
    </button>
  )

  return (
    <span className={styles.actions}>
      {control &&
        button(
          'pause',
          paused ? 'resume' : 'pause',
          paused ? t('web_admin_overview_action_resume') : t('web_admin_overview_action_pause'),
          !remote || playstate.isPending,
          () => playstate.mutate({ sessionId, command: paused ? 'Unpause' : 'Pause' }),
        )}
      {control && button('stop', 'stop', t('web_admin_overview_action_stop'), !remote, () => setStopping(true))}
      {button('message', 'message', t('web_admin_overview_action_message'), !canMessage, () => setComposing(true))}
      <Confirm
        // it ends another person's playback: a stray Enter must not (starts on Cancel)
        tone="danger"
        open={stopping}
        title={t('web_admin_overview_stop_playback_title', { p1: user })}
        body={t(transcoding ? 'web_admin_overview_stop_playback_body_converting' : 'web_admin_overview_stop_playback_body', { p1: title, p2: device || t('web_admin_overview_stop_playback_device'), p3: user })}
        confirmLabel={t('web_admin_overview_stop_playback_confirm')}
        onCancel={() => setStopping(false)}
        onConfirm={() => {
          setStopping(false)
          playstate.mutate({ sessionId, command: 'Stop' })
        }}
      />
      <WebDialog open={composing} onClose={() => setComposing(false)} title={t('web_admin_overview_message_title', { p1: user })} size="normal">
        <div className={form.form}>
          {(device || client) && <p className={dialogStyles.sub}>{[device, client].filter(Boolean).join(' · ')}</p>}
          <label className={form.field}>
            <span className={form.label}>{t('web_admin_overview_message_field')}</span>
            <textarea
              className={dialogStyles.textarea}
              value={text}
              rows={4}
              maxLength={MESSAGE_MAX_CHARS}
              onChange={(e) => setText(e.target.value.slice(0, MESSAGE_MAX_CHARS))}
              onKeyDown={(e) => {
                // Ctrl or Cmd + Enter sends; Enter alone is a new line
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault()
                  send()
                }
              }}
              autoFocus
              autoComplete="off"
            />
          </label>
          <div className={dialogStyles.note}>
            <span>{t('web_admin_overview_message_note', { p2: user })}</span>
            <span className={dialogStyles.count}>{t('web_admin_overview_message_count', { p1: text.length, p2: MESSAGE_MAX_CHARS })}</span>
          </div>
          <DialogButtons>
            <WebButton kind="text" onClick={() => setComposing(false)}>
              {t('web_admin_kit_cancel')}
            </WebButton>
            <WebButton kind="primary" disabled={text.trim() === ''} onClick={send} data-admin-message-send>
              {t('web_admin_overview_message_send')}
            </WebButton>
          </DialogButtons>
        </div>
      </WebDialog>
    </span>
  )
}
