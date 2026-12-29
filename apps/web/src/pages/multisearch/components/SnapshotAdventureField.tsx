import { formatNumber } from '@dfragon/lib/number-format'
import type { ChangeEvent } from 'react'

export function SnapshotAdventureField({
  slot,
  value,
  notice,
  onChange
}: {
  slot: number
  value: string
  notice: string
  onChange: (value: string) => void
}): React.JSX.Element {
  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange(event.target.value)
  }

  return (
    <input
      type="text"
      aria-label={`${formatNumber(slot)}번 모험단`}
      placeholder="모험단 이름"
      title={notice || undefined}
      value={value}
      onChange={handleChange}
      className="field-inline h-6 w-full max-w-[130px] border-dashed px-2 py-0 text-sm text-fg-adventure focus:border-solid"
    />
  )
}
