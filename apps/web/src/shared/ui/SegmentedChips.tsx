import { type ReactNode, useRef } from 'react'
import { useIndicatorSlide } from '#shared/lib/animations/useIndicatorSlide'

export function SegmentedChips({ children }: { children: ReactNode }): React.JSX.Element {
  const containerRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLSpanElement>(null)

  useIndicatorSlide({
    containerRef,
    indicatorRef: thumbRef,
    targetSelector: '.chip[data-pressed]',
    positionedAttribute: 'data-positioned'
  })

  return (
    <div ref={containerRef} className="chip-segmented">
      <span ref={thumbRef} aria-hidden="true" className="chip-segmented-thumb" />
      {children}
    </div>
  )
}
