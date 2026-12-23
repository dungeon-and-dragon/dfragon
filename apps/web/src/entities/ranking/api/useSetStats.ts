import { type SetStats, setStatsSchema } from '#entities/ranking/model/set-stats'
import { type SetStatsFilter } from '#entities/ranking/model/ranking-stats'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'
import { requestJobStats } from './job-stats-request'

function setStatsKey(filter: SetStatsFilter) {
  return [
    'set-stats',
    filter.jobId ?? null,
    filter.jobGrowId ?? null,
    filter.role ?? null,
    filter.sample ?? null
  ]
}

function requestSetStats(filter: SetStatsFilter): Promise<SetStats> {
  return requestJobStats('/stats/sets', setStatsSchema, filter)
}

export function useSetStats(filter: SetStatsFilter): LoadedResult<SetStats> {
  return useLoadedResult(setStatsKey(filter), () => requestSetStats(filter))
}
