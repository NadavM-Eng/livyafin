// Setting, changing or removing a profile's PIN (upstream SetPinFlow), on the sign-in page and in Settings › Profile protection.
import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from '../../../app/toast'
import { WebDialog } from '../../../ui/web/WebDialog'
import { hasArrowKeys, isPinLongEnough } from './pin'
import { PinArrowRow, PinEntryDots, PinPad } from './PinEntry'
import { usePinInput } from './usePinInput'
import styles from './PinEntry.module.css'

type PinCreateProps = {
  title: string
  onTextChange: (value: string) => void
  /** null hides the confirm hint and OK key (the remove variant). */
  onConfirm: ((value: string) => void) | null
  /** Keep the arrow row on touch screens (the PIN being typed holds arrows); a new PIN on a touch screen is digits. */
  arrowsOnTouch?: boolean
}

/**
 * `PinEntryCreate` (PinEntry.kt:110-172): title, hint row, dots and "Press center to confirm"; Enter (or the
 * OK key) confirms. The column itself takes focus so every key lands in the PIN.
 */
function PinEntryCreate({ title, onTextChange, onConfirm, arrowsOnTouch = false }: PinCreateProps) {
  const { t } = useTranslation()
  const input = usePinInput(onTextChange)
  return (
    <div
      className={styles.column}
      tabIndex={-1}
      data-pin-create
      data-testid="pin-create"
      onKeyDown={(e) => {
        if (input.onKeyDown(e)) return
        // Enter on a keypad button presses that button; anywhere else it confirms (isEnterKey).
        if (e.key === 'Enter' && onConfirm && !(e.target as HTMLElement).closest('button')) {
          e.preventDefault()
          onConfirm(input.value)
        }
      }}
    >
      <h2 className={styles.title}>{title}</h2>
      <PinArrowRow onKey={input.append} onTouch={arrowsOnTouch} />
      <PinEntryDots count={input.value.length} />
      {onConfirm && <p className={styles.hint}>{t('web_press_enter_to_confirm')}</p>}
      <PinPad onKey={input.append} onBackspace={input.backspace} onConfirm={onConfirm ? () => onConfirm(input.value) : undefined} />
    </div>
  )
}

type FlowState = 'ENTER_PIN_TO_REMOVE' | 'VERIFY_TO_CHANGE' | 'ENTER_PIN' | 'CONFIRM_PIN'

export type SetPinFlowProps = {
  currentPin: string | null
  /** `change` (web addition, Settings): type the current PIN, then enter and confirm a new one. */
  mode?: 'set-or-remove' | 'change'
  onAddPin: (pin: string) => void
  onRemovePin: () => void
  onDismiss: () => void
}

/**
 * `SetPinFlow` (W/ui/preferences/SetPinFlow.kt): with a PIN set, typing it removes it (ENTER_PIN_TO_REMOVE);
 * otherwise ENTER_PIN (at least 4 keys, else "PIN must be 4 keys or longer") then CONFIRM_PIN ("Incorrect"
 * and back to ENTER_PIN on mismatch). Change mode types the current PIN first (VERIFY_TO_CHANGE), then asks for
 * the new one.
 */
export function SetPinFlow({ currentPin, mode = 'set-or-remove', onAddPin, onRemovePin, onDismiss }: SetPinFlowProps) {
  const { t } = useTranslation()
  const hasPin = !!currentPin?.trim()
  const [state, setState] = useState<FlowState>(!hasPin ? 'ENTER_PIN' : mode === 'change' ? 'VERIFY_TO_CHANGE' : 'ENTER_PIN_TO_REMOVE')
  const pending = useRef('')
  const focusColumn = () => document.querySelector<HTMLElement>('[data-pin-create]')
  const go = (next: FlowState) => {
    setState(next)
    requestAnimationFrame(() => focusColumn()?.focus())
  }
  const removeCheck = useCallback(
    (v: string) => {
      if (v === currentPin) onRemovePin()
    },
    [currentPin, onRemovePin],
  )
  const verifyCheck = (v: string) => {
    if (v === currentPin) go('ENTER_PIN')
  }
  const noop = useCallback(() => {}, [])

  return (
    <WebDialog open onClose={onDismiss} label={t(state === 'CONFIRM_PIN' ? 'confirm_pin' : 'enter_pin')} initialFocus={focusColumn}>
      {(state === 'ENTER_PIN_TO_REMOVE' || state === 'VERIFY_TO_CHANGE') && (
        <PinEntryCreate
          key={state}
          title={t('enter_pin')}
          onTextChange={state === 'VERIFY_TO_CHANGE' ? verifyCheck : removeCheck}
          onConfirm={null}
          arrowsOnTouch={hasArrowKeys(currentPin)}
        />
      )}
      {state === 'ENTER_PIN' && (
        <PinEntryCreate
          key={state}
          title={t(mode === 'change' && hasPin ? 'web_new_pin' : 'enter_pin')}
          onTextChange={noop}
          onConfirm={(v) => {
            if (isPinLongEnough(v)) {
              pending.current = v
              go('CONFIRM_PIN')
            } else {
              toast(t('pin_too_short'))
            }
          }}
        />
      )}
      {state === 'CONFIRM_PIN' && (
        <PinEntryCreate
          key={state}
          title={t('confirm_pin')}
          onTextChange={noop}
          onConfirm={(v) => {
            if (v === pending.current) {
              onAddPin(pending.current)
            } else {
              toast(t('incorrect'))
              go('ENTER_PIN')
            }
          }}
        />
      )}
    </WebDialog>
  )
}
