import { type ItemStats, itemStatsSchema } from '#entities/ranking/model/item-stats'
import { type SetStatsFilter } from '#entities/ranking/model/ranking-stats'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'
import { requestJobStats } from './job-stats-request'

function itemStatsKey(filter: SetStatsFilter) {
  return [
    'item-stats',
    filter.jobId ?? null,
    filter.jobGrowId ?? null,
    filter.role ?? null,
    filter.sample ?? null
  ]
}

function requestItemStats(filter: SetStatsFilter): Promise<ItemStats> {
  return requestJobStats('/stats/items', itemStatsSchema, filter)
}

export function useItemStats(filter: SetStatsFilter): LoadedResult<ItemStats> {
  return useLoadedResult(itemStatsKey(filter), () => requestItemStats(filter))
}
