import { type ReactNode, useRef } from 'react'
import { useIndicatorSlide } from '#shared/lib/animations/useIndicatorSlide'

export function SegmentedChips({
  children,
  variant = 'solid'
}: {
  children: ReactNode
  variant?: 'solid' | 'underline'
}): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)

  useIndicatorSlide({
    containerRef,
    indicatorRef: thumbRef,
    targetSelector: '.chip[data-pressed]',
    positionedAttribute: 'data-positioned'
  })

  const underline = variant === 'underline'
  const group = underline ? 'chip-segmented chip-segmented-underline' : 'chip-segmented'
  const indicator = underline ? 'chip-underline-indicator' : 'chip-segmented-thumb'

  return (
    <div ref={containerRef} className={group}>
      <span ref={thumbRef} aria-hidden="true" className={indicator} />
      {children}
    </div>
  )
}
