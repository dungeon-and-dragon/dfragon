import { useId } from 'react'
import type { CharacterPage } from '#entities/character'
import { useWorldBossRankings } from '#entities/ranking'
import { WorldBossRankingRow } from '#widgets/character-table'
import './world-boss-rankings.css'

export function WorldBossRankings({
  characterPage
}: {
  characterPage: CharacterPage
}): React.JSX.Element | null {
  const titleId = useId()
  const rankings = useWorldBossRankings()

  if (rankings.status !== 'success' || rankings.value.entries.length === 0) {
    return null
  }

  return (
    <section aria-labelledby={titleId} className="pt-8">
      <h2 id={titleId} className="border-b border-line pb-2 text-base font-semibold text-fg">
        월드보스 : 감염지
      </h2>
      <ol
        role="list"
        className="m-0 grid list-none gap-x-4 p-0 min-[768px]:grid-flow-col min-[768px]:grid-cols-2 min-[768px]:grid-rows-[repeat(5,auto)]"
      >
        {rankings.value.entries.map((entry, index) => (
          <WorldBossRankingRow
            key={JSON.stringify([entry.jobName, entry.jobGrowName, entry.rank])}
            entry={entry}
            rank={index + 1}
            characterPage={characterPage}
          />
        ))}
      </ol>
    </section>
  )
}
