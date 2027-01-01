import { formatNumber } from '@dfragon/lib/number-format'
import { ChipGroup, Select } from '@dfragon/ui'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import type { ReactNode } from 'react'

type ChoiceProps = {
  label: string
  value: string
  options: readonly string[]
  change: (value: string) => void
}

export function Choice({
  label,
  value,
  options,
  change,
  children,
  compact = false
}: ChoiceProps & { children?: ReactNode; compact?: boolean }) {
  const choose = (next: string | null) => {
    if (next != null) {
      change(next)
    }
  }

  return (
    <Select.Root value={value} onValueChange={choose}>
      <Select.Trigger aria-label={label} size={compact ? 'xs' : 'sm'}>
        <span className="truncate">{children ?? value}</span>
      </Select.Trigger>
      <Select.Popup>
        {[...new Set(options)].map((option) => (
          <Select.Item key={option} value={option}>
            <Select.ItemText>{option}</Select.ItemText>
          </Select.Item>
        ))}
      </Select.Popup>
    </Select.Root>
  )
}

export function Segments({ label, value, options, change }: ChoiceProps) {
  return (
    <SegmentedChips>
      <ChipGroup
        aria-label={label}
        items={options.map((text) => ({ label: text, value: text }))}
        value={value}
        onValueChange={change}
      />
    </SegmentedChips>
  )
}

export function Delta({ value }: { value: number }) {
  if (!value) {
    return null
  }

  return (
    <span
      className={`num text-xs font-medium ${value > 0 ? 'text-game-increase' : 'text-game-decrease'}`}
    >
      {formatNumber(value, { signDisplay: 'always' })}
    </span>
  )
}
