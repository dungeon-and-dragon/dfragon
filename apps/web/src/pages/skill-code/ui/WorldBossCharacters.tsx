import type { WorldBossRankingJob } from '@dfragon/lib/world-boss-rankings'
import { useWorldBossRankings } from '#entities/ranking'
import { StateMessage } from '#shared/ui/StateMessage'
import { WorldBossRankingRow } from '#widgets/character-table'
import type { SkillCharacter } from '#pages/skill-code/api/skill-code'

export function WorldBossCharacters({
  job,
  onSelect
}: {
  job: WorldBossRankingJob | undefined
  onSelect: (character: SkillCharacter) => void
}): React.JSX.Element {
  const rankings = useWorldBossRankings(job)
  if (rankings.status === 'loading') {
    return <StateMessage kind="pending">받는 중</StateMessage>
  }

  if (rankings.status === 'error') {
    return <StateMessage kind="error">캐릭터 목록을 불러오지 못했습니다</StateMessage>
  }

  if (rankings.value.entries.length === 0) {
    return <StateMessage kind="empty">랭킹 데이터가 없습니다.</StateMessage>
  }

  return (
    <ol className="m-0 list-none p-0">
      {rankings.value.entries.map((entry, index) => (
        <WorldBossRankingRow
          key={JSON.stringify([entry.jobName, entry.jobGrowName, entry.rank])}
          entry={entry}
          rank={job ? entry.rank : index + 1}
          onSelect={onSelect}
        />
      ))}
    </ol>
  )
}
