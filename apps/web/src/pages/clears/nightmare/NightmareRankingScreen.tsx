import { formatNumber } from '@dfragon/lib/number-format'
import { StateMessage } from '#shared/ui/StateMessage'
import { Pagination } from '@dfragon/ui'
import { useState } from 'react'
import { type FameRankingFilter, useStatsSettings } from '#entities/ranking'
import { ListBox } from '#shared/ui/ListBox'
import { RankingFilterBox } from '#widgets/ranking-filter'
import { useNightmareRanking } from './api/useNightmareRanking'
import { FunNotice } from './FunNotice'
import { GrowTopScatterChart } from './grow-charts'
import type { NightmareRanking } from './nightmare-ranking'
import { NightmareClearStats } from './NightmareClearStats'
import { NightmareRankingHeader } from './NightmareRankingHeader'
import { NightmareRankingTable } from './NightmareRankingTable'
import {
  ANY_TRIALS,
  growTopsOf,
  rankingJobGrowOf,
  rankingRowsOf,
  rankingWithTrials,
  type RankingRow,
  type TrialPattern
} from './ranking-rows'
import { CLEAR_NOTICE, NoticeLine } from './ScoreNotice'
import { TrialFilter } from './TrialFilter'

const PAGE_SIZE = 50
const EMPTY_MESSAGE = '조건에 맞는 캐릭터가 없습니다.'

function listNameOf({ jobId, jobGrowId }: FameRankingFilter, mergedSize: number): string {
  const found = rankingJobGrowOf({ jobId, jobGrowId })
  if (found === undefined) {
    return `전체 상위 ${formatNumber(mergedSize)}명`
  }

  const { job, grow } = found

  return `${job.name} ${grow.name} 순위`
}

export function NightmareRankingScreen({
  week,
  onWeekSelect
}: Readonly<{
  week: string | undefined
  onWeekSelect: (weekStart: string) => void
}>): React.JSX.Element {
  return (
    <div className="flex flex-col">
      <NightmareRankingHeader />
      <NightmareClearStats week={week} onWeekSelect={onWeekSelect} />
      <RankingSections />
      <FunNotice />
    </div>
  )
}

function RankingSections(): React.JSX.Element {
  const result = useNightmareRanking()
  const { nightmareMergedRankingSize } = useStatsSettings()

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

      return <Ranking ranking={result.value} mergedSize={nightmareMergedRankingSize} />
  }
}

function Ranking({
  ranking,
  mergedSize
}: {
  ranking: NightmareRanking
  mergedSize: number
}): React.JSX.Element {
  const [filter, setFilter] = useState<FameRankingFilter>({})
  const [trialPattern, setTrialPattern] = useState<TrialPattern>(ANY_TRIALS)
  const trialed = rankingWithTrials(ranking, trialPattern)
  const equipmentTops = growTopsOf(ranking, 'equipment')
  const buffTops = growTopsOf(ranking, 'buff')
  const topsByKind = { equipment: equipmentTops, buff: buffTops }

  return (
    <>
      <GrowTopScatterChart topsByKind={topsByKind} />
      <section aria-label="시련 단계" className="section px-4 py-3">
        <TrialFilter pattern={trialPattern} onChange={setTrialPattern} />
      </section>
      <RankingFilterBox filter={filter} onChange={setFilter} growRequired allJobs />
      <ListBox name={listNameOf(filter, mergedSize)}>
        <p className="px-4 pt-3">
          <NoticeLine>{CLEAR_NOTICE}</NoticeLine>
        </p>
        <RankingPages
          key={`${filter.jobId}/${filter.jobGrowId}/${filter.role}/${trialPattern.join(',')}`}
          rows={rankingRowsOf(trialed, filter, mergedSize)}
          showsGrow={filter.jobGrowId === undefined}
        />
      </ListBox>
    </>
  )
}

function RankingPages({
  rows,
  showsGrow
}: {
  rows: RankingRow[]
  showsGrow: boolean
}): React.JSX.Element {
  const [page, setPage] = useState(1)
  const pageCount = Math.ceil(rows.length / PAGE_SIZE)
  if (pageCount > 0 && page > pageCount) {
    setPage(pageCount)
  }
  const currentPage = pageCount > 0 ? Math.min(Math.max(1, page), pageCount) : 1
  const shown = rows.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  function handlePageChange(next: number): void {
    const clamped = Math.min(Math.max(1, next), Math.max(1, pageCount))
    setPage(clamped)
  }

  if (rows.length === 0) {
    return <StateMessage kind="empty">{EMPTY_MESSAGE}</StateMessage>
  }

  return (
    <>
      <NightmareRankingTable rows={shown} showsGrow={showsGrow} />
      {pageCount > 1 && (
        <Pagination page={currentPage} pageCount={pageCount} onPageChange={handlePageChange} />
      )}
    </>
  )
}
