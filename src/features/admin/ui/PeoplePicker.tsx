// The admin people filter as a multiple choice in the drop-down's look: the trigger sums the choice up ("All people", "Everyone except Test", "3 people"); its pop-up has "All people" (a toggle: everyone or nobody, a dash when some are chosen), a search from nine people on, and one checkbox with an avatar per person.
import clsx from 'clsx'
import { useEffect, useId, useRef, useState } from 'react'
import { useFollowAnchor } from '../../../ui/web/usePopupEvents'
import { SETTLE_MS } from './settle'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { menuPositionBelow } from '../../../ui/lib/menuPosition'
import { useAnchoredOverlay } from '../../../ui/lib/useAnchoredOverlay'
import { Avatar } from './Avatar'
import { ALL_PEOPLE, includesPerson, isAllPeople, peopleSummary, togglePerson, type PeopleChoice } from './peopleChoice'
import { CheckInput } from '../../../ui/web/CheckInput'
import styles from './PeoplePicker.module.css'
import selectStyles from '../../../ui/web/Select.module.css'

/** From this many people on, the pop-up offers a search. */
const SEARCH_FROM = 9

export type PeoplePickerProps = {
  value: PeopleChoice
  onChange: (next: PeopleChoice) => void
  people: readonly { id: string; name: string }[]
  /** Accessible name. */
  label: string
  /** Largest width of the trigger in px. */
  width?: number
  name?: string
}

export function PeoplePicker({ value: given, onChange: report, people, label, width = 240, name }: PeoplePickerProps) {
  // the choice reaches the address a moment later (a navigation): show it at once, until the address has it
  const [pending, setPending] = useState<{ choice: PeopleChoice; basis: string } | null>(null)
  const basis = JSON.stringify(given)
  const value = pending && pending.basis === basis ? pending.choice : given
  // ticking several people quickly: the boxes answer at once, the page (button text, tiles, table) changes once,
  // SETTLE_MS after the last tick, with the final choice
  const queued = useRef<{ timer: number; choice: PeopleChoice } | null>(null)
  const flush = () => {
    const q = queued.current
    if (!q) return
    window.clearTimeout(q.timer)
    queued.current = null
    report(q.choice)
  }
  const onChange = (next: PeopleChoice) => {
    setPending({ choice: next, basis })
    if (queued.current) window.clearTimeout(queued.current.timer)
    queued.current = { choice: next, timer: window.setTimeout(flush, SETTLE_MS) }
  }
  // closing the list or leaving the page sends what is queued at once
  const flushRef = useRef(flush)
  useEffect(() => {
    flushRef.current = flush
  })
  useEffect(() => () => flushRef.current(), [])
  const { t } = useTranslation()
  const id = useId()
  // the trigger while the list is open (null: closed); the list is at least as wide
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const open = anchor != null
  const [query, setQuery] = useState('')
  const ids = people.map((p) => p.id)
  const names = new Map(people.map((p) => [p.id, p.name]))
  const summary = peopleSummary(given, (x) => names.get(x))
  const all = isAllPeople(value)
  const partial = !all && !(value.kind === 'only' && value.ids.length === 0)
  const q = query.trim().toLocaleLowerCase()
  const shown = q ? people.filter((p) => p.name.toLocaleLowerCase().includes(q)) : people

  // the list follows its trigger while the page scrolls: placed again on every scroll
  const [scrolls, setScrolls] = useState(0)
  useFollowAnchor(open, () => setScrolls((n) => n + 1))
  // every way out keeps the choice: Escape, Back, a press outside, a resize; focus goes back to the trigger
  const { ref: pop, style: placed, close } = useAnchoredOverlay({
    open,
    anchor,
    onClose: () => {
      flushRef.current()
      setAnchor(null)
      setQuery('')
    },
    place: menuPositionBelow,
    placeKey: String(scrolls),
  })

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? `${id}-people` : undefined}
        aria-label={`${label}: ${t(summary.key, { p1: summary.p1, count: summary.count })}`}
        className={clsx(selectStyles.select, styles.trigger, open && selectStyles.open)}
        style={{ maxWidth: width }}
        onClick={(e) => (open ? close() : setAnchor(e.currentTarget))}
        data-focusable
        data-admin-people={name}
      >
        <span className={selectStyles.value} dir="auto">
          {t(summary.key, { p1: summary.p1, count: summary.count })}
        </span>
        <svg className={selectStyles.chevron} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 10l5 5 5-5" />
        </svg>
      </button>
      {open &&
        createPortal(
          <div
            ref={pop}
            id={`${id}-people`}
            role="dialog"
            aria-label={label}
            className={styles.pop}
            style={{ ...placed, minWidth: anchor?.offsetWidth }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                close()
              }
            }}
            data-admin-people-list
          >
            {people.length >= SEARCH_FROM && (
              <input
                type="search"
                className={styles.search}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('web_admin_kit_people_search')}
                aria-label={t('web_admin_kit_people_search')}
                data-focusable
              />
            )}
            <label className={clsx(styles.row, styles.allRow)}>
              {/* some but not everyone: the box shows a dash, and reads as "mixed" */}
              <CheckInput checked={all} mixed={partial} onChange={() => onChange(all ? { kind: 'only', ids: [] } : ALL_PEOPLE)} data-admin-people-all />
              <span>{t('web_admin_kit_people_all')}</span>
            </label>
            <ul className={styles.list}>
              {shown.map((p) => (
                <li key={p.id}>
                  <label className={styles.row}>
                    <CheckInput checked={includesPerson(value, p.id)} onChange={() => onChange(togglePerson(value, p.id, ids))} data-admin-person-toggle={p.id} />
                    <Avatar name={p.name} id={p.id} size={24} />
                    <span className={styles.name} dir="auto">
                      {p.name}
                    </span>
                  </label>
                </li>
              ))}
              {shown.length === 0 && <li className={styles.empty}>{t('web_admin_kit_people_no_match')}</li>}
            </ul>
          </div>,
          document.body,
        )}
    </>
  )
}
