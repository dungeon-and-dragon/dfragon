import type { AdventureRecap } from '#entities/adventure-guild'
import { ChapterRail } from './RecapFrame'

export function RecapPlayback({ recap }: { recap: AdventureRecap }): React.JSX.Element {
  return (
    <div className="relative">
      <header className="px-6 py-8">
        <p className="m-0 text-xs font-medium text-fg-muted">모험단 시즌 기록</p>
        <h1 className="m-0 text-xl font-bold tracking-heading text-on-image">
          {recap.adventureName}
        </h1>
      </header>
      <ChapterRail activeChapter={1} />
    </div>
  )
}
