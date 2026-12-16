import type { ReactNode } from 'react'
import { useLockedViewportHeight } from './useLockedViewportHeight'

export function RecapFrame({
  fullscreen = false,
  children
}: {
  fullscreen?: boolean
  children: ReactNode
}): React.JSX.Element {
  const { frameRef, probeRef } = useLockedViewportHeight()

  return (
    <div
      ref={frameRef}
      style={{ colorScheme: 'dark' }}
      className="flex w-full justify-center bg-canvas font-sans text-sm text-fg antialiased"
    >
      {fullscreen && (
        <div ref={probeRef} aria-hidden="true" className="invisible fixed top-0 left-0 h-svh w-0" />
      )}
      <div
        className={`relative box-border grid w-full sm:w-[420px] sm:border-x sm:border-line ${
          fullscreen ? 'min-h-[var(--recap-viewport-height,100svh)]' : 'aspect-[9/16]'
        }`}
      >
        {children}
      </div>
    </div>
  )
}

const CHAPTER_COUNT = 7

export function ChapterRail({ activeChapter }: { activeChapter: number }): React.JSX.Element {
  return (
    <ol
      aria-label="장면 순서"
      className="pointer-events-none absolute top-1/2 right-3 z-20 m-0 flex -translate-y-1/2 list-none flex-col items-center gap-2 p-0"
    >
      {Array.from({ length: CHAPTER_COUNT }, (_, index) => {
        const chapter = index + 1
        const active = chapter === activeChapter

        return (
          <li
            key={chapter}
            aria-current={active ? 'step' : undefined}
            className={
              active
                ? 'h-4 w-1 rounded-badge bg-on-image'
                : 'h-1 w-1 rounded-badge bg-on-image opacity-35'
            }
          >
            <span className="sr-only">{chapter}장면</span>
          </li>
        )
      })}
    </ol>
  )
}
