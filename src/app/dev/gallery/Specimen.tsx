// One row of the dev gallery: which kit and file a component comes from, then the component drawn once per state.
import clsx from 'clsx'
import type { ReactNode } from 'react'
import styles from './Specimen.module.css'

export type Kit = 'TV' | 'web' | 'admin'

/** hover, focus and pressed are forced by the cell (forcedStates.ts); the others are props. */
export type GalleryState = 'default' | 'hover' | 'focus' | 'pressed' | 'on' | 'mixed' | 'disabled' | 'error'

export type Look = { on: boolean; mixed: boolean; disabled: boolean; error: boolean }

/** The usual sets of states: a button's, an on/off control's and a field's. */
const SETS = {
  interactive: ['default', 'hover', 'focus', 'pressed', 'disabled'],
  toggle: ['default', 'on', 'hover', 'focus', 'disabled'],
  field: ['default', 'hover', 'focus', 'disabled', 'error'],
} as const satisfies Record<string, readonly GalleryState[]>

const FORCED = new Set<GalleryState>(['hover', 'focus', 'pressed'])

export function Specimen({
  kit,
  name,
  file,
  note,
  states = ['default'],
  wide,
  render,
}: {
  kit: Kit
  name: string
  file: string
  note?: string
  states?: keyof typeof SETS | readonly GalleryState[]
  /** Cells at least 320 wide (rows, tables, panels) instead of the sample's own width. */
  wide?: boolean
  render: (look: Look) => ReactNode
}) {
  return (
    <div className={styles.specimen} data-gallery-specimen={name}>
      <div className={styles.label}>
        <span className={styles.kit} data-kit={kit}>
          {kit}
        </span>
        <strong className={styles.name}>{name}</strong>
        <code className={styles.file}>{file}</code>
        {note && <span className={styles.note}>{note}</span>}
      </div>
      <div className={styles.cells}>
        {(typeof states === 'string' ? SETS[states] : states).map((s) => (
          <div key={s} className={clsx(styles.cell, wide && styles.wide)} data-force={FORCED.has(s) ? s : undefined}>
            <span className={styles.state}>{s}</span>
            <div className={styles.sample}>
              {render({ on: s === 'on' || s === 'mixed', mixed: s === 'mixed', disabled: s === 'disabled', error: s === 'error' })}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
