import { formatNumber } from '@dfragon/lib/number-format'
import type { WorldBossRankingEntry } from '@dfragon/lib/world-boss-rankings'
import { Link } from '@tanstack/react-router'
import {
  CHARACTER_PAGE_PATHS,
  type CharacterDisplay,
  type CharacterPage,
  characterIdentitySchema,
  characterImageUrl,
  displayJobName,
  Portrait,
  ServerBadge
} from '#entities/character'
import { RankNumber } from './RankNumber'
import './world-boss-rankings.css'

const rankRarities = ['primordial', 'epic', 'legendary'] as const

export function WorldBossRankingRow({
  entry,
  rank,
  characterPage = 'detail',
  onSelect
}: {
  entry: WorldBossRankingEntry
  rank: number
  characterPage?: CharacterPage
  onSelect?: (
    character: Pick<CharacterDisplay, 'serverId' | 'characterId' | 'characterName'>
  ) => void
}): React.JSX.Element {
  const { serverId, characterId, characterName, jobName, score } = entry
  const server = characterIdentitySchema.shape.serverId.safeParse(serverId)
  const identity =
    server.success && characterId !== null ? { serverId: server.data, characterId } : null
  const image = identity !== null ? characterImageUrl(identity) : undefined
  const job = displayJobName(entry)
  const nameClass = 'block truncate text-sm font-semibold text-fg'

  function select(): void {
    if (identity) {
      onSelect?.({ ...identity, characterName })
    }
  }

  function nameContent(): React.JSX.Element {
    if (onSelect) {
      return (
        <button
          type="button"
          disabled={!identity}
          data-search-history-item={identity ? '' : undefined}
          onClick={select}
          className={`${nameClass} text-left after:absolute after:inset-0 enabled:cursor-pointer enabled:hover:text-signal disabled:text-fg-disabled`}
          title={characterName}
        >
          {characterName}
        </button>
      )
    }

    if (!identity) {
      return (
        <span className={nameClass} title={characterName}>
          {characterName}
        </span>
      )
    }

    return (
      <Link
        to={CHARACTER_PAGE_PATHS[characterPage]}
        params={identity}
        className={`link ${nameClass} after:absolute after:inset-0`}
        title={characterName}
      >
        {characterName}
      </Link>
    )
  }

  return (
    <li
      data-rarity={rankRarities[rank - 1]}
      className={`world-boss-row relative flex min-w-0 items-center gap-2 border-b border-line ${onSelect ? 'h-12 px-2 last:border-b-0' : 'p-2'}`}
    >
      <span className="world-boss-place grid size-6 shrink-0 place-items-center">
        <span className="sr-only">순위 </span>
        <RankNumber rank={rank} />
      </span>
      <div className="portrait portrait-sm">
        <Portrait src={image} jobName={jobName} />
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2">
        {nameContent()}
        <span className="num text-right text-sm font-semibold text-fg">
          <span className="sr-only">점수 </span>
          {formatNumber(score)}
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
