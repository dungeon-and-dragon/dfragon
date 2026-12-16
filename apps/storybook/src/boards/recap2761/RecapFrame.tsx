import type { ReactNode } from 'react'

export type RecapFrameHeight = 'viewport' | 'ratio-9-16' | 'ratio-9-20' | 'scroll'

const CHAPTER_COUNT = 7

function frameHeightClass(heightMode: RecapFrameHeight): string {
  switch (heightMode) {
    case 'ratio-9-16':
      return 'h-[667px] sm:h-[764px]'
    case 'ratio-9-20':
      return 'h-[833px] sm:h-[860px]'
    case 'scroll':
      return 'min-h-dvh'
    default:
      return 'h-dvh min-h-[667px] sm:h-[820px] sm:max-h-dvh'
  }
}

export function ChapterRail({ activeChapter }: { activeChapter: number }): React.JSX.Element {
  return (
    <nav
      aria-label="장면 순서"
      className="pointer-events-none absolute top-1/2 right-3 z-20 flex -translate-y-1/2 flex-col items-center gap-2"
    >
      {Array.from({ length: CHAPTER_COUNT }, (_, index) => {
        const chapter = index + 1
        const active = chapter === activeChapter

        return (
          <span
            key={chapter}
            aria-current={active ? 'step' : undefined}
            className={
              active
                ? 'h-4 w-1 rounded-badge bg-on-image'
                : 'h-1 w-1 rounded-badge bg-on-image opacity-35'
            }
          />
        )
      })}
    </nav>
  )
}

export function RecapFrame({
  activeChapter,
  heightMode = 'viewport',
  children
}: {
  activeChapter?: number
  heightMode?: RecapFrameHeight
  children: ReactNode
}): React.JSX.Element {
  const heightClass = frameHeightClass(heightMode)

  return (
    <div
      style={{ colorScheme: 'dark' }}
      className="flex min-h-dvh w-full items-center justify-center bg-canvas font-sans text-sm text-fg antialiased"
    >
      <div
        className={`relative w-full overflow-hidden bg-canvas sm:w-[420px] sm:border-x sm:border-line ${heightClass}`}
      >
        {children}
        {activeChapter != null && <ChapterRail activeChapter={activeChapter} />}
      </div>
    </div>
  )
}
