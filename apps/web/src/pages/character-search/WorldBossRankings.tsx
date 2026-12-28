import type { WorldBossRankingEntry } from '@dfragon/lib/world-boss-rankings'
import { Link } from '@tanstack/react-router'
import { useId } from 'react'
import {
  CHARACTER_PAGE_PATHS,
  characterIdentitySchema,
  characterImageUrl,
  displayJobName,
  Portrait,
  ServerBadge
} from '#entities/character'
import { RankNumber } from '#widgets/character-table'
import { useWorldBossRankings } from './api/useWorldBossRankings'
import './world-boss-rankings.css'

const rankRarities = ['primordial', 'epic', 'legendary'] as const
const scoreFormat = new Intl.NumberFormat('ko-KR')

function WorldBossRankingRow({
  entry,
  rank
}: {
  entry: WorldBossRankingEntry
  rank: number
}): React.JSX.Element {
  const { serverId, characterId, characterName, jobName, score } = entry
  const server = characterIdentitySchema.shape.serverId.safeParse(serverId)
  const identity =
    server.success && characterId !== null ? { serverId: server.data, characterId } : null
  const image = identity !== null ? characterImageUrl(identity) : undefined
  const job = displayJobName(entry)
  const nameClass = 'block truncate text-sm font-semibold text-fg'

  return (
    <li
      data-rarity={rankRarities[rank - 1]}
      className="world-boss-row flex min-w-0 items-center gap-2 border-b border-line p-2"
    >
      <span className="world-boss-place grid size-6 shrink-0 place-items-center">
        <span className="sr-only">순위 </span>
        <RankNumber rank={rank} />
      </span>
      <div className="portrait portrait-sm">
        <Portrait src={image} jobName={jobName} />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        {identity !== null ? (
          <Link
            to={CHARACTER_PAGE_PATHS.detail}
            params={identity}
            className={`link ${nameClass}`}
            title={characterName}
          >
            {characterName}
          </Link>
        ) : (
          <span className={nameClass} title={characterName}>
            {characterName}
          </span>
        )}
        <span className="num text-right text-sm font-semibold text-fg">
          <span className="sr-only">점수 </span>
          {scoreFormat.format(score)}
        </span>
        <div className="col-span-full flex min-w-0 items-center gap-2">
          {server.success ? (
            <ServerBadge serverId={server.data} />
          ) : (
            <span className="truncate text-xs text-fg-muted" title={serverId}>
              {serverId}
            </span>
          )}
          <span className="truncate text-xs text-fg-subtle" title={job}>
            {job}
          </span>
        </div>
      </div>
    </li>
  )
}

export function WorldBossRankings(): React.JSX.Element | null {
  const titleId = useId()
  const rankings = useWorldBossRankings()

  if (rankings.status !== 'success' || rankings.value.entries.length === 0) {
    return null
  }

  return (
    <section aria-labelledby={titleId} className="pt-8">
      <h2 id={titleId} className="border-b border-line pb-2 text-base font-semibold text-fg">
        월드보스 : 감염지 TOP 10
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
          />
        ))}
      </ol>
    </section>
  )
}
