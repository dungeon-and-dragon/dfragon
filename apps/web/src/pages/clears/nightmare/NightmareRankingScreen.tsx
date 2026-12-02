import { ChipGroup, type ChipGroupItem, Pagination } from '@dfragon/ui'
import { useState } from 'react'
import type { FameRankingFilter } from '#entities/ranking'
import { ListBox } from '#shared/ui/ListBox'
import { SegmentedChips } from '#shared/ui/SegmentedChips'
import { RankingFilterBox } from '#widgets/ranking-filter'
import { useNightmareRanking } from './api/useNightmareRanking'
import { ActionPointChart, EfficiencyChart, GrowScatterChart } from './grow-charts'
import type { NightmareRanking } from './nightmare-ranking'
import { NightmareClearStats } from './NightmareClearStats'
import { NightmareRankingHeader } from './NightmareRankingHeader'
import { NightmareRankingTable } from './NightmareRankingTable'
import {
  dealerEfficiencyOf,
  growEfficienciesOf,
  growMediansOf,
  growScoresOf,
  MERGED_RANKING_SIZE,
  rankingJobGrowOf,
  rankingRowsOf,
  rankingWithClears,
  type ClearFilter
} from './ranking-rows'

const PAGE_SIZE = 50
const CLEAR_CHOICES: readonly ChipGroupItem<ClearFilter>[] = [
  { value: 'cleared', label: '클리어' },
  { value: 'all', label: '전체' }
]

function listNameOf({ jobId, jobGrowId }: FameRankingFilter): string {
  const found = rankingJobGrowOf({ jobId, jobGrowId })
  if (found === undefined) {
    return `전체 상위 ${MERGED_RANKING_SIZE}명`
  }

  const { job, grow } = found

  return `${job.name} ${grow.name} 순위`
}

export function NightmareRankingScreen(): React.JSX.Element {
  return (
    <div className="flex flex-col">
      <NightmareRankingHeader />
      <NightmareClearStats />
      <RankingSections />
    </div>
  )
}

function RankingSections(): React.JSX.Element {
  const result = useNightmareRanking()

  switch (result.status) {
    case 'loading':
      return <div aria-busy="true" className="min-h-dvh" />
    case 'error':
      return (
        <p role="alert" className="section state state-error">
          {result.message}
        </p>
      )
    case 'success':
      if (result.value === null) {
        return <p className="section state">랭킹 데이터가 없습니다.</p>
      }

      return <Ranking ranking={result.value} />
  }
}

function Ranking({ ranking }: { ranking: NightmareRanking }): React.JSX.Element {
  const [filter, setFilter] = useState<FameRankingFilter>({})
  const [clearFilter, setClearFilter] = useState<ClearFilter>('cleared')
  const charted = rankingWithClears(ranking, clearFilter)

  return (
    <>
      <section aria-label="통계 대상" className="section flex items-center gap-4 px-4 py-3">
        <h2 className="label m-0">캐릭터</h2>
        <SegmentedChips>
          <ChipGroup
            aria-label="통계 대상"
            items={CLEAR_CHOICES}
            value={clearFilter}
            onValueChange={setClearFilter}
          />
        </SegmentedChips>
      </section>
      <ActionPointChart grows={growScoresOf(charted)} />
      <GrowScatterChart
        grows={growMediansOf(charted)}
        referenceSlope={dealerEfficiencyOf(charted)}
      />
      <EfficiencyChart grows={growEfficienciesOf(charted)} />
      <RankingFilterBox filter={filter} onChange={setFilter} growRequired allJobs />
      <ListBox name={listNameOf(filter)}>
        <RankingPages
          key={`${filter.jobId}/${filter.jobGrowId}`}
          ranking={ranking}
          filter={filter}
        />
      </ListBox>
    </>
  )
}

function RankingPages({
  ranking,
  filter
}: {
  ranking: NightmareRanking
  filter: FameRankingFilter
}): React.JSX.Element {
  const [page, setPage] = useState(1)
  const rows = rankingRowsOf(ranking, filter)
  const pageCount = Math.ceil(rows.length / PAGE_SIZE)
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  if (rows.length === 0) {
    return <p className="state">랭킹에 없는 전직입니다.</p>
  }

  return (
    <>
      <NightmareRankingTable rows={shown} showsGrow={filter.jobGrowId === undefined} />
      {pageCount > 1 && <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />}
    </>
  )
}
