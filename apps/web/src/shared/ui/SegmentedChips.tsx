import { type ChipGroupItem, ToggleChipGroup } from '@dfragon/ui'
import { useRef } from 'react'
import { useIndicatorSlide } from '#shared/lib/animations/useIndicatorSlide'

export function SegmentedChips<Value extends string>({
  items,
  value,
  onValueChange,
  'aria-label': ariaLabel
}: {
  items: readonly ChipGroupItem<Value>[]
  value: Value | null
  onValueChange: (value: Value | null) => void
  'aria-label': string
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)

  useIndicatorSlide({
    containerRef,
    indicatorRef: thumbRef,
    targetSelector: '.chip[data-pressed]'
  })

  return (
    <div ref={containerRef} className="chip-segmented">
      <span ref={thumbRef} aria-hidden="true" className="chip-segmented-thumb" />
      <ToggleChipGroup
        aria-label={ariaLabel}
        items={items}
        value={value}
        onValueChange={onValueChange}
      />
    </div>
  )
}
