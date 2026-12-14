import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { WebButton } from '../../ui/web/WebButton'
import { WebDialog } from '../../ui/web/WebDialog'
import { TextInput } from '../../ui/web/TextInput'

export type StringInputDialogProps = {
  title: string
  initialValue: string
  onSave: (value: string) => void
  onClose: () => void
}

/**
 * `StringInputDialog` (StringInputDialog.kt): a title, a single-line text box (no autocorrect, Enter saves), Cancel
 * and Save. Web: the web kit's dialog (upstream: a BasicDialog at 3dp, 512dp wide, Cancel / Save spaced around).
 * Mount it only while open so the text starts from `initialValue`.
 */
export function StringInputDialog({ title, initialValue, onSave, onClose }: StringInputDialogProps) {
  const { t } = useTranslation()
  const [value, setValue] = useState(initialValue)
  return (
    <WebDialog
      open
      onClose={onClose}
      title={title}
      buttons={
        <>
          <WebButton kind="text" onClick={onClose}>
            {t('cancel')}
          </WebButton>
          <WebButton kind="primary" onClick={() => onSave(value)}>
            {t('save')}
          </WebButton>
        </>
      }
    >
      <TextInput
        value={value}
        onChange={setValue}
        onSubmit={(v) => onSave(v)}
        label={title}
        autoFocus
        autoComplete="off"
        enterKeyHint="done"
        width="full"
      />
    </WebDialog>
  )
}
