import { type ReactNode, useRef } from 'react'
import { useIndicatorSlide } from '#shared/lib/animations/useIndicatorSlide'

export function SegmentedChips({
  children,
  variant = 'solid'
}: {
  children: ReactNode
  variant?: 'solid' | 'underline'
}): React.JSX.Element {
  if (variant === 'underline') {
    return <div className="chip-segmented chip-segmented-underline">{children}</div>
  }

  return <SlidingChips>{children}</SlidingChips>
}

function SlidingChips({ children }: { children: ReactNode }): React.JSX.Element {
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
