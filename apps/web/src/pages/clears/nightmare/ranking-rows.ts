import { DEFAULT_STATS_SETTINGS } from '@dfragon/lib/stats-settings'
import {
  displayJobName,
  type MaleCrusaderRole,
  RANKING_JOBS,
  type RankingGrow,
  type RankingJob
} from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'
import {
  type GrowRanking,
  type NightmareRankedCharacter,
  type NightmareRanking,
  MAX_TRIAL_LEVEL,
  TRIALS
} from './nightmare-ranking'

// 클리어 집계의 각인된 악몽 그래프처럼 장비 점수 30만 미만은 클리어 뒤 사냥용 장비로 바꾼 점수로 보고 통계에서 뺀다.
// 2026-12-03 랭킹 딜러 6,607명 가운데 24명이다.
const MIN_EQUIPMENT_SCORE = 300_000

export type RankingRow = NightmareRankedCharacter & Readonly<{ growName: string }>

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
function mergedRows(grows: readonly GrowRanking[], size: number): RankingRow[] {
  const sorted = grows
    .flatMap(rowsOfGrow)
    .toSorted((left, right) => right.actionPoint - left.actionPoint)
    .slice(0, size)

  let rank = 0

  return sorted.map((row, index) => {
    if (sorted[index - 1]?.actionPoint !== row.actionPoint) {
      rank = index + 1
    }

    return { ...row, rank }
  })
}

function hasEquipmentScore({ maxScore }: NightmareRankedCharacter): boolean {
  return maxScore?.calculator === 'equipment'
}

// 남자 크루세이더는 딜러, 버퍼가 같은 전직 id라 게임 랭킹에서는 한 목록이다.
// 장비 점수가 있으면 딜러, 아니면 버퍼로 나누고 순위는 게임 순위를 그대로 둔다.
function rowsOfRole(rows: readonly RankingRow[], role: MaleCrusaderRole | undefined): RankingRow[] {
  if (role === undefined) {
    return [...rows]
  }

  const isDealer = role === 'dealer'

  return rows.filter((row) => hasEquipmentScore(row) === isDealer)
}

export function rankingRowsOf(
  ranking: NightmareRanking,
  filter: FameRankingFilter,
  mergedSize = DEFAULT_STATS_SETTINGS.nightmareMergedRankingSize
): RankingRow[] {
  const { jobId, jobGrowId, role } = filter

  if (jobId === undefined) {
    return mergedRows(ranking.grows, mergedSize)
  }

  const grow = ranking.grows.find(
    (candidate) => candidate.jobId === jobId && candidate.jobGrowId === jobGrowId
  )

  if (grow === undefined) {
    return []
  }

  return rowsOfRole(rowsOfGrow(grow), role)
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

export type ScoreKind = 'equipment' | 'buff'

export type GrowTop = Readonly<{
  key: string
  jobId: string
  jobGrowId: string
  name: string
  actionPoint: number
  score: number
  trials: readonly number[]
}>

function isAllTrialsMax({ trials }: Readonly<{ trials: readonly number[] }>): boolean {
  return trials.every((level) => level === MAX_TRIAL_LEVEL)
}

function scoreOfKind({ maxScore }: NightmareRankedCharacter, kind: ScoreKind): number | undefined {
  if (maxScore?.calculator !== kind) {
    return undefined
  }

  if (kind === 'equipment' && maxScore.value < MIN_EQUIPMENT_SCORE) {
    return undefined
  }

  return maxScore.value
}

// 장비 점수와 버프 점수는 단위가 달라 종류마다 그 점수가 있는 캐릭터 가운데 가장 순위가 높은 캐릭터를 쓴다.
// 그래서 딜러와 버퍼가 한 목록인 남자 크루세이더는 장비에서는 가장 높은 딜러, 버프에서는 가장 높은 버퍼가 들어간다.
export function growTopsOf(ranking: NightmareRanking, kind: ScoreKind): GrowTop[] {
  return ranking.grows.flatMap((grow) => {
    const [top] = grow.characters
      .filter((character) => scoreOfKind(character, kind) !== undefined)
      .toSorted((left, right) => left.rank - right.rank)
    const score = top !== undefined ? scoreOfKind(top, kind) : undefined

    if (top === undefined || score === undefined) {
      return []
    }

    const { jobId, jobGrowId } = grow
    const name = growNameOf(grow)
    const { actionPoint, trials } = top
    const key = `${jobId}/${jobGrowId}`

    return [{ key, jobId, jobGrowId, name, actionPoint, score, trials }]
  })
}

export type TrendLine = Readonly<{ slope: number; intercept: number }>

// 액션 포인트는 시련 단계가 거의 정해서, 추세선은 시련이 모두 3단계인 1위끼리만 긋는다.
// 상위 100명 가운데 3333이 없는 전직의 1위는 점으로만 찍는다.
export function trendOf(allTops: readonly GrowTop[]): TrendLine | null {
  const tops = allTops.filter(isAllTrialsMax)

  if (tops.length < 2) {
    return null
  }

  const meanX = tops.reduce((sum, { score }) => sum + score, 0) / tops.length
  const meanY = tops.reduce((sum, { actionPoint }) => sum + actionPoint, 0) / tops.length
  const covariance = tops.reduce(
    (sum, { score, actionPoint }) => sum + (score - meanX) * (actionPoint - meanY),
    0
  )
  const variance = tops.reduce((sum, { score }) => sum + (score - meanX) ** 2, 0)

  if (variance === 0) {
    return null
  }

  const slope = covariance / variance
  const intercept = meanY - slope * meanX

  return { slope, intercept }
}
