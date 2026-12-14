// The custom CSS dialog of the Server page (board S-Server-Libraries): the text with line numbers beside it, Done keeps it in the draft.
import form from '../../../ui/web/DialogForm.module.css'
import { DialogButtons } from '../../../ui/web/DialogButtons'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../../ui/web/WebButton'
import { WebDialog } from '../../../ui/web/WebDialog'
import styles from './Server.module.css'

export function CssDialog({ open, value, onClose, onDone }: { open: boolean; value: string; onClose: () => void; onDone: (css: string) => void }) {
  const { t } = useTranslation()
  return (
    <WebDialog open={open} onClose={onClose} title={t('web_admin_server_css_title')} size="wide">
      {open && <CssForm value={value} onClose={onClose} onDone={onDone} />}
    </WebDialog>
  )
}

function CssForm({ value, onClose, onDone }: { value: string; onClose: () => void; onDone: (css: string) => void }) {
  const { t } = useTranslation()
  const [text, setText] = useState(value)
  const gutter = useRef<HTMLDivElement>(null)
  const lines = text === '' ? 1 : text.split('\n').length
  return (
    <div className={form.form} data-admin-css>
      <p className={form.help}>{t('web_admin_server_css_help')}</p>
      {/* line numbers beside the text, scrolled with it (S-Server-Libraries) */}
      <div className={styles.code} dir="ltr">
        <div ref={gutter} className={styles.gutter} aria-hidden="true">
          {Array.from({ length: lines }, (_, i) => (
            <span key={i}>{i + 1}</span>
          ))}
        </div>
        <textarea
          className={styles.textarea}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onScroll={(e) => {
            if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop
          }}
          rows={12}
          spellCheck={false}
          wrap="off"
          aria-label={t('web_admin_server_css_title')}
          autoFocus
        />
      </div>
      <p className={form.help}>{t('web_admin_server_css_lines', { count: lines })}</p>
      <DialogButtons>
        <WebButton kind="text" onClick={onClose}>
          {t('web_admin_kit_cancel')}
        </WebButton>
        <WebButton kind="primary" onClick={() => onDone(text)}>
          {t('web_admin_server_done')}
        </WebButton>
      </DialogButtons>
    </div>
  )
}
