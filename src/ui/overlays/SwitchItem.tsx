// A list row that is one on/off switch: the whole row is the control (role="switch", aria-checked), the Switch at its end only draws.
import { Switch } from '../inputs/Switch'
import { ListItem, type ListItemProps } from './ListItem'

export type SwitchItemProps = Omit<ListItemProps, 'role' | 'checked' | 'trailing' | 'onClick'> & {
  checked: boolean
  onChange: (checked: boolean) => void
}

/** `SwitchPreference.kt`'s row: a ListItem with a trailing Switch; a click (Enter, Space) anywhere toggles. */
export function SwitchItem({ checked, onChange, ...rest }: SwitchItemProps) {
  return <ListItem {...rest} role="switch" checked={checked} trailing={<Switch checked={checked} presentational />} onClick={() => onChange(!checked)} />
}
