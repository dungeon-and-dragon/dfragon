import {
  type WorldBossRankingJob,
  type WorldBossRankingsResponse,
  worldBossRankingsResponseSchema
} from '@dfragon/lib/world-boss-rankings'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

export function useWorldBossRankings(
  job?: WorldBossRankingJob
): LoadedResult<WorldBossRankingsResponse> {
  return useLoadedResult(['world-boss-rankings', job], ({ signal }) =>
    requestJson('/world-boss/rankings', worldBossRankingsResponseSchema, {
      signal,
      searchParams: job
    })
  )
}
