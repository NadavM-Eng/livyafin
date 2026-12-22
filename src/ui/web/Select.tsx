// The app's one drop-down (owner, 2026-12-05: our own, not the browser's; admin pages and Settings' choice rows): a trigger with a chevron and a purple outline on hover, focus and while open, and a pop-up list in the app's menu look with a check on the chosen item and an optional second line; keyboard (arrows, Home/End, Page keys, typing to jump, Enter, Escape) and listbox roles; after a finger, the TV's centred list (PC versus TV).
import clsx from 'clsx'
import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { useFollowAnchor } from './usePopupEvents'
import { createPortal } from 'react-dom'
import { moveFocus } from '../../app/spatialNav'
import { fieldArrowExit } from '../lib/fieldArrowExit'
import { lastInputWasTouch } from '../lib/inputModality'
import { menuPositionBelow } from '../lib/menuPosition'
import { DialogPopup } from '../overlays/DialogPopup'
import { SelectedDot } from '../overlays/SelectedDot'
import { useAnchoredOverlay } from '../lib/useAnchoredOverlay'
import styles from './Select.module.css'

/** `hint`: a quiet figure at the option's end in the list (a count). */
export type SelectOption = { value: string; label: string; disabled?: boolean; hint?: string; /** A second line under the label (what the choice means). */ detail?: string }

export type SelectProps = {
  value: string
  onChange: (value: string) => void
  options: readonly SelectOption[]
  /** Accessible name. */
  label: string
  /** Largest width in px (default 260). */
  width?: number
  disabled?: boolean
  name?: string
  className?: string
  style?: CSSProperties
}

/** Typing within this long builds one search ("ger" finds German); after it a new search starts. */
const TYPEAHEAD_MS = 600

export function Select({ value, onChange, options: given, label, width = 260, disabled, name, className, style }: SelectProps) {
  // a value listed twice (the server's cultures repeat some codes) shows once, the first label wins
  const options = given.filter((o, i) => given.findIndex((x) => x.value === o.value) === i)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  // the trigger while the list is open (null: closed); the list is at least as wide
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const open = anchor != null
  const [active, setActive] = useState(-1)
  const typed = useRef({ text: '', at: 0 })
  const selectedIndex = options.findIndex((o) => o.value === value)
  const current = options[selectedIndex]

  const enabledFrom = useCallback(
    (start: number, step: 1 | -1) => {
      for (let i = start; i >= 0 && i < options.length; i += step) if (!options[i]?.disabled) return i
      return -1
    },
    [options],
  )

  // after a finger the choices are the TV's centred list (CLAUDE.md "PC versus TV"), not the drop-down; the trigger
  // while it is open (null: closed), where focus goes back
  const [sheet, setSheet] = useState<HTMLButtonElement | null>(null)
  const openList = (at?: number) => {
    if (disabled) return
    if (lastInputWasTouch()) return setSheet(trigger.current)
    setActive(at ?? (selectedIndex >= 0 ? selectedIndex : enabledFrom(0, 1)))
    setAnchor(trigger.current)
  }
  // the list follows its trigger while the page scrolls: placed again on every scroll
  const [scrolls, setScrolls] = useState(0)
  useFollowAnchor(open, () => setScrolls((n) => n + 1))
  // placed under the trigger (above when there is no room); Back, a press outside and a resize close it, focus goes back to the trigger
  const { ref: list, style: placed, close } = useAnchoredOverlay<HTMLElement, HTMLUListElement>({ open, anchor, onClose: () => setAnchor(null), place: menuPositionBelow, placeKey: String(scrolls) })
  const choose = (i: number) => {
    const o = options[i]
    if (!o || o.disabled) return
    if (o.value !== value) onChange(o.value)
    close()
  }

  // focus moves into the list itself once it is placed (its rows take no focus); the active row stays in view
  const shown = open && placed.visibility !== 'hidden'
  useEffect(() => {
    if (shown) list.current?.focus({ preventScroll: true })
  }, [shown, list])
  useEffect(() => {
    if (!open || active < 0) return
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active, list])

  /** Typing jumps to the next option whose label starts with what was typed. */
  const typeahead = (key: string, from: number): number | null => {
    if (key.length !== 1 || key === ' ') return null
    const now = Date.now()
    const t = typed.current
    t.text = now - t.at < TYPEAHEAD_MS ? t.text + key.toLocaleLowerCase() : key.toLocaleLowerCase()
    t.at = now
    const n = options.length
    const start = t.text.length > 1 ? from : from + 1
    for (let k = 0; k < n; k++) {
      const i = (((start + k) % n) + n) % n
      const o = options[i]
      if (o && !o.disabled && o.label.toLocaleLowerCase().startsWith(t.text)) return i
    }
    return null
  }

  const onTriggerKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    // Up and Down on the closed drop-down go on to the app's spatial navigation (the row above or below), as on any
    // other row: an arrow-key user is never held on a choice row. Enter, Space and Alt+Down open the list.
    if (e.key === 'Enter' || e.key === ' ' || (e.altKey && e.key === 'ArrowDown')) {
      e.preventDefault()
      e.stopPropagation()
      openList()
      return
    }
    const jump = typeahead(e.key, selectedIndex)
    if (jump != null) {
      e.preventDefault()
      openList(jump)
      return
    }
    // Left and Right hand focus back to the app's spatial navigation, as the other fields do
    const rtl = getComputedStyle(e.currentTarget).direction === 'rtl'
    const dir = fieldArrowExit(e.key, { value: '', selectionStart: 0, selectionEnd: 0 }, rtl, e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
    if ((dir === 'left' || dir === 'right') && moveFocus(dir)) e.preventDefault()
  }

  const onListKey = (e: KeyboardEvent<HTMLUListElement>) => {
    const step = (from: number, d: 1 | -1) => {
      const i = enabledFrom(from + d, d)
      return i < 0 ? from : i
    }
    let next: number | null = null
    switch (e.key) {
      case 'ArrowDown':
        next = step(active, 1)
        break
      case 'ArrowUp':
        next = step(active, -1)
        break
      case 'Home':
        next = enabledFrom(0, 1)
        break
      case 'End':
        next = enabledFrom(options.length - 1, -1)
        break
      case 'PageDown':
        next = enabledFrom(Math.min(options.length - 1, active + 10), -1)
        break
      case 'PageUp':
        next = enabledFrom(Math.max(0, active - 10), 1)
        break
      case 'Enter':
      case ' ':
        e.preventDefault()
        e.stopPropagation()
        choose(active)
        return
      case 'Escape':
        e.preventDefault()
        e.stopPropagation()
        close()
        return
      case 'Tab':
        close()
        return
      default:
        next = typeahead(e.key, active)
    }
    if (next != null) {
      e.preventDefault()
      e.stopPropagation()
      setActive(next)
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? `${id}-list` : undefined}
        aria-label={label}
        aria-disabled={disabled || undefined}
        disabled={disabled}
        name={name}
        value={value}
        data-focusable
        data-admin-select={name}
        className={clsx(styles.select, open && styles.open, className)}
        style={{ maxWidth: width, ...style }}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onTriggerKey}
      >
        <span className={styles.value} dir="auto">
          {current?.label ?? ''}
        </span>
        <svg className={styles.chevron} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>
      {open &&
        createPortal(
          <ul
            ref={list}
            id={`${id}-list`}
            role="listbox"
            aria-label={label}
            aria-activedescendant={active >= 0 ? `${id}-o${active}` : undefined}
            tabIndex={-1}
            className={styles.menu}
            style={{ ...placed, minWidth: anchor?.offsetWidth }}
            onKeyDown={onListKey}
            data-admin-select-list
          >
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-o${i}`}
                role="option"
                aria-selected={i === selectedIndex}
                aria-disabled={o.disabled || undefined}
                data-index={i}
                data-active={i === active || undefined}
                className={styles.option}
                onPointerMove={() => !o.disabled && i !== active && setActive(i)}
                onClick={() => choose(i)}
              >
                <span className={styles.check} aria-hidden="true">
                  {i === selectedIndex && (
                    <svg viewBox="0 0 24 24">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </span>
                <span dir="auto" className={styles.optionLabel}>
                  {o.label}
                  {o.detail && <span className={styles.detail}>{o.detail}</span>}
                </span>
                {o.hint && <span className={styles.hint}>{o.hint}</span>}
              </li>
            ))}
          </ul>,
          document.body,
        )}
      {sheet && (
        <DialogPopup
          open
          title={label}
          onClose={() => setSheet(null)}
          initialFocusIndex={selectedIndex}
          returnFocus={sheet}
          items={options.map((o, i) => ({
            key: o.value,
            headline: o.label,
            supporting: o.detail,
            leading: <SelectedDot selected={i === selectedIndex} />,
            disabled: o.disabled,
            onSelect: () => o.value !== value && onChange(o.value),
          }))}
        />
      )}
    </>
  )
}
