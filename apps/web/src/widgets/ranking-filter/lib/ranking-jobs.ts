import {
  RANKING_JOBS,
  type RankingGrow,
  type RankingJob,
  withMaleCrusaderRole
} from '#entities/character'
import type { FameRankingFilter } from '#entities/ranking'

export function growLabel({ name, role }: RankingGrow): string {
  return withMaleCrusaderRole(name, role ?? null)
}

export function growFilter(job: RankingJob, { jobGrowId, role }: RankingGrow): FameRankingFilter {
  return { jobId: job.jobId, jobGrowId, ...(role !== undefined && { role }) }
}

function isGrowSelected(grow: RankingGrow, filter: FameRankingFilter): boolean {
  return grow.jobGrowId === filter.jobGrowId && grow.role === filter.role
}

function selectedJobLabel(filter: FameRankingFilter): string | null {
  const job = RANKING_JOBS.find((candidate) => candidate.jobId === filter.jobId)
  if (job === undefined) {
    return null
  }

  const grow = job.grows.find((candidate) => isGrowSelected(candidate, filter))
  if (grow === undefined) {
    return job.name
  }

  return growLabel(grow)
}

export function rankingName(filter: FameRankingFilter, setLabel: string | null = null): string {
  const parts = [selectedJobLabel(filter), setLabel, '검색 결과'].filter((part) => part !== null)

  return parts.join(' ')
}
