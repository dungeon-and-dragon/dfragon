import {
  displayJobName,
  isMaleCrusaderJob,
  RANKING_JOBS,
  type RankingGrow,
  type RankingJob
} from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'
import type { BoxStats } from '#shared/ui/chart/chart-geometry'
import {
  type GrowRanking,
  type NightmareRankedCharacter,
  type NightmareRanking,
  TRIALS
} from './nightmare-ranking'

export const MERGED_RANKING_SIZE = 100
export const EFFICIENCY_UNIT = 10_000
// 클리어 집계의 분포처럼 값이 있는 캐릭터가 20명 미만인 전직은 분포를 내지 않는다.
const MIN_EFFICIENCY_CHARACTERS = 20
// 클리어 집계의 각인된 악몽 그래프처럼 장비 점수 30만 미만은 클리어 뒤 사냥용 장비로 바꾼 점수로 보고 통계에서 뺀다.
// 2026-12-03 랭킹 딜러 6,607명 가운데 24명이고, 그대로 두면 장비 점수 1만당 액션 포인트가 수십만으로 튄다.
const MIN_EQUIPMENT_SCORE = 300_000

export type RankingRow = NightmareRankedCharacter & Readonly<{ growName: string }>

export type GrowScores = Readonly<{
  key: string
  name: string
  stats: BoxStats
}>

export type RankingJobGrow = Readonly<{ job: RankingJob; grow: RankingGrow }>

export function rankingJobGrowOf({
  jobId,
  jobGrowId
}: Readonly<{ jobId?: string; jobGrowId?: string }>): RankingJobGrow | undefined {
  const job = RANKING_JOBS.find((candidate) => candidate.jobId === jobId)
  const grow = job?.grows.find((candidate) => candidate.jobGrowId === jobGrowId)
  if (job === undefined || grow === undefined) {
    return undefined
  }

  return { job, grow }
}

function growNameOf(grow: GrowRanking): string {
  const found = rankingJobGrowOf(grow)
  if (found === undefined) {
    return grow.jobGrowId
  }

  return displayJobName({ jobName: found.job.name, jobGrowName: found.grow.name })
}

function rowsOfGrow(grow: GrowRanking): RankingRow[] {
  const growName = growNameOf(grow)

  return grow.characters.map((character) => ({ ...character, growName }))
}

// 여러 전직을 합친 순위는 액션 포인트가 같으면 같은 순위다.
function mergedRows(grows: readonly GrowRanking[]): RankingRow[] {
  const sorted = grows
    .flatMap(rowsOfGrow)
    .toSorted((left, right) => right.actionPoint - left.actionPoint)
    .slice(0, MERGED_RANKING_SIZE)

  let rank = 0

  return sorted.map((row, index) => {
    if (sorted[index - 1]?.actionPoint !== row.actionPoint) {
      rank = index + 1
    }

    return { ...row, rank }
  })
}

// 남자 크루세이더는 딜러, 버퍼가 같은 전직 id라 게임 랭킹처럼 한 목록을 함께 본다.
export function rankingRowsOf(ranking: NightmareRanking, filter: FameRankingFilter): RankingRow[] {
  const { jobId, jobGrowId } = filter
  if (jobId === undefined) {
    return mergedRows(ranking.grows)
  }

  const grow = ranking.grows.find(
    (candidate) => candidate.jobId === jobId && candidate.jobGrowId === jobGrowId
  )
  if (grow === undefined) {
    return []
  }

  return rowsOfGrow(grow)
}

// 클리어 집계의 분포처럼 percentile_disc로 골라 언제나 실제 값 하나다.
function percentileOf(ascending: readonly number[], share: number): number {
  const index = Math.max(0, Math.ceil(share * ascending.length) - 1)
  const value = ascending[index]
  if (value === undefined) {
    throw new RangeError('값이 없는 전직은 분포를 낼 수 없습니다.')
  }

  return value
}

function statsOf(values: readonly number[]): BoxStats {
  const ascending = values.toSorted((left, right) => left - right)
  const p5 = percentileOf(ascending, 0.05)
  const p25 = percentileOf(ascending, 0.25)
  const median = percentileOf(ascending, 0.5)
  const p75 = percentileOf(ascending, 0.75)
  const p95 = percentileOf(ascending, 0.95)
  const max = percentileOf(ascending, 1)

  return { p5, p25, median, p75, p95, max }
}

export function growScoresOf(ranking: NightmareRanking): GrowScores[] {
  return ranking.grows
    .filter(({ characters }) => characters.length > 0)
    .map((grow) => {
      const name = growNameOf(grow)
      const stats = statsOf(grow.characters.map(({ actionPoint }) => actionPoint))

      return { key: `${grow.jobId}/${grow.jobGrowId}`, name, stats }
    })
    .toSorted((left, right) => right.stats.max - left.stats.max)
}

type DealerScore = Readonly<{ actionPoint: number; equipmentScore: number }>

export type GrowMedians = Readonly<{
  key: string
  jobId: string
  jobGrowId: string
  name: string
  actionPoint: number
  equipmentScore: number
  efficiency: number
}>

function dealerScoreOf({ actionPoint, maxScore }: NightmareRankedCharacter): DealerScore[] {
  if (maxScore?.calculator !== 'equipment' || maxScore.value < MIN_EQUIPMENT_SCORE) {
    return []
  }

  return [{ actionPoint, equipmentScore: maxScore.value }]
}

// 버프 점수는 장비 점수와 단위가 달라 버퍼를 빼고, 딜러와 버퍼가 한 목록인 남자 크루세이더는 전직째 뺀다.
function dealerGrowsOf(
  ranking: NightmareRanking
): Readonly<{ grow: GrowRanking; dealers: DealerScore[] }>[] {
  return ranking.grows
    .filter((grow) => !isMaleCrusaderJob(grow))
    .map((grow) => {
      const dealers = grow.characters.flatMap(dealerScoreOf)

      return { grow, dealers }
    })
    .filter(({ dealers }) => dealers.length >= MIN_EFFICIENCY_CHARACTERS)
}

function efficiencyOf({ actionPoint, equipmentScore }: DealerScore): number {
  return actionPoint / (equipmentScore / EFFICIENCY_UNIT)
}

export function growEfficienciesOf(ranking: NightmareRanking): GrowScores[] {
  return dealerGrowsOf(ranking)
    .map(({ grow, dealers }) => {
      const name = growNameOf(grow)
      const stats = statsOf(dealers.map(efficiencyOf))

      return { key: `${grow.jobId}/${grow.jobGrowId}`, name, stats }
    })
    .toSorted((left, right) => right.stats.median - left.stats.median)
}

function medianOf(values: readonly number[]): number {
  return percentileOf(
    values.toSorted((left, right) => left - right),
    0.5
  )
}

export function growMediansOf(ranking: NightmareRanking): GrowMedians[] {
  return dealerGrowsOf(ranking).map(({ grow, dealers }) => {
    const { jobId, jobGrowId } = grow
    const name = growNameOf(grow)
    const actionPoint = medianOf(dealers.map((dealer) => dealer.actionPoint))
    const equipmentScore = medianOf(dealers.map((dealer) => dealer.equipmentScore))
    const efficiency = medianOf(dealers.map(efficiencyOf))

    return {
      key: `${jobId}/${jobGrowId}`,
      jobId,
      jobGrowId,
      name,
      actionPoint,
      equipmentScore,
      efficiency
    }
  })
}

// 산점도 기준선의 기울기로, 차트에 그린 전직의 딜러 전원의 장비 점수 1당 액션 포인트 중앙값이다.
export function dealerEfficiencyOf(ranking: NightmareRanking): number | null {
  const dealers = dealerGrowsOf(ranking).flatMap(({ dealers }) => dealers)
  if (dealers.length === 0) {
    return null
  }

  return medianOf(dealers.map(({ actionPoint, equipmentScore }) => actionPoint / equipmentScore))
}

// 클리어하지 않은 캐릭터는 액션 포인트가 크게 낮아, 차트에서 뺀 모습도 볼 수 있게 한다.
export function clearedRanking(ranking: NightmareRanking): NightmareRanking {
  const grows = ranking.grows.map((grow) => {
    const characters = grow.characters.filter(({ cleared }) => cleared)

    return { ...grow, characters }
  })

  return { ...ranking, grows }
}

export type TrialPattern = readonly (number | null)[]

export const ANY_TRIALS: TrialPattern = TRIALS.map(() => null)

function matchesTrials({ trials }: NightmareRankedCharacter, pattern: TrialPattern): boolean {
  return pattern.every((level, index) => level === null || trials[index] === level)
}

export function rankingWithTrials(
  ranking: NightmareRanking,
  pattern: TrialPattern
): NightmareRanking {
  const grows = ranking.grows.map((grow) => {
    const characters = grow.characters.filter((character) => matchesTrials(character, pattern))

    return { ...grow, characters }
  })

  return { ...ranking, grows }
}
