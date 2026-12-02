import { Checkbox, Pagination } from '@dfragon/ui'
import { useState } from 'react'
import type { FameRankingFilter } from '#entities/ranking'
import { ListBox } from '#shared/ui/ListBox'
import { RankingFilterBox } from '#widgets/ranking-filter'
import { useNightmareRanking } from './api/useNightmareRanking'
import { ActionPointChart, EfficiencyChart, GrowScatterChart } from './grow-charts'
import type { NightmareRanking } from './nightmare-ranking'
import { NightmareClearStats } from './NightmareClearStats'
import { NightmareRankingHeader } from './NightmareRankingHeader'
import { NightmareRankingTable } from './NightmareRankingTable'
import {
  ANY_TRIALS,
  clearedRanking,
  dealerEfficiencyOf,
  growEfficienciesOf,
  growMediansOf,
  growScoresOf,
  MERGED_RANKING_SIZE,
  rankingJobGrowOf,
  rankingRowsOf,
  rankingWithTrials,
  type TrialPattern
} from './ranking-rows'
import { TrialFilter } from './TrialFilter'
import { CLEAR_NOTICE, NoticeLine } from './ScoreNotice'

const PAGE_SIZE = 50
const EMPTY_MESSAGE = '조건에 맞는 캐릭터가 없습니다.'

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
  const [clearedOnly, setClearedOnly] = useState(true)
  const [trialPattern, setTrialPattern] = useState<TrialPattern>(ANY_TRIALS)
  const trialed = rankingWithTrials(ranking, trialPattern)
  const charted = clearedOnly ? clearedRanking(trialed) : trialed
  const hasCharted = charted.grows.some(({ characters }) => characters.length > 0)

  return (
    <>
      <section aria-label="통계 대상" className="section flex flex-col gap-3 px-4 py-3">
        <TrialFilter pattern={trialPattern} onChange={setTrialPattern} />
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
            <Checkbox checked={clearedOnly} onCheckedChange={setClearedOnly} />
            클리어한 유저만
          </label>
          <NoticeLine>{CLEAR_NOTICE}</NoticeLine>
        </div>
      </section>
      {hasCharted ? (
        <>
          <ActionPointChart grows={growScoresOf(charted)} />
          <GrowScatterChart
            grows={growMediansOf(charted)}
            referenceSlope={dealerEfficiencyOf(charted)}
          />
          <EfficiencyChart grows={growEfficienciesOf(charted)} />
        </>
      ) : (
        <p className="section state">{EMPTY_MESSAGE}</p>
      )}
      <RankingFilterBox filter={filter} onChange={setFilter} growRequired allJobs />
      <ListBox name={listNameOf(filter)}>
        <RankingPages
          key={`${filter.jobId}/${filter.jobGrowId}/${trialPattern.join(',')}`}
          ranking={trialed}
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
    return <p className="state">{EMPTY_MESSAGE}</p>
  }

  return (
    <>
      <NightmareRankingTable rows={shown} showsGrow={filter.jobGrowId === undefined} />
      {pageCount > 1 && <Pagination page={page} pageCount={pageCount} onPageChange={setPage} />}
    </>
  )
}
