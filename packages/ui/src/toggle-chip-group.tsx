import { ToggleGroup } from '@base-ui/react/toggle-group'
import { ChipImpl } from './chip'
import type { ChipGroupItem } from './chip-group'

export type ToggleChipGroupProps<Value extends string> = {
  items: readonly ChipGroupItem<Value>[]
  value: Value | null
  onValueChange: (value: Value | null) => void
  size?: 'sm' | 'md'
  'aria-label'?: string
  'aria-labelledby'?: string
}

function selectedValues<Value extends string>(value: Value | null): Value[] {
  if (value === null) {
    return []
  }

  return [value]
}

export function ToggleChipGroup<Value extends string>({
  items,
  value,
  onValueChange,
  size = 'sm',
  ...labelProps
}: ToggleChipGroupProps<Value>): React.JSX.Element {
  // 이미 고른 칩을 다시 누르면 빈 배열이 오고, 이때 선택을 푼다.
  function change([next]: Value[]): void {
    if (next === undefined) {
      onValueChange(null)

      return
    }

    onValueChange(next)
  }

  return (
    <ToggleGroup
      {...labelProps}
      value={selectedValues(value)}
      onValueChange={change}
      className="chip-group"
    >
      {items.map((item) => (
        <ChipImpl
          key={item.value}
          value={item.value}
          className={size === 'md' ? 'chip-md' : undefined}
        >
          {item.label}
        </ChipImpl>
      ))}
    </ToggleGroup>
  )
}
