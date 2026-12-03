import type { z } from 'zod'
import { SearchHttpFailure } from '#shared/api/api-error'
import { createJsonRequest } from '#shared/api/json-request'
import type { SetStatsFilter } from '#entities/ranking/model/ranking-stats'
import type { SkillStatsJob } from '#entities/ranking/model/skill-stats'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

function jobSearchParams(filter: SetStatsFilter): Record<string, string> {
  if (filter.jobGrowId !== undefined && filter.jobId === undefined) {
    throw new SearchHttpFailure('INVALID_SEARCH_QUERY')
  }

  const sample = filter.sample ?? 'all'

  return {
    ...(filter.jobId !== undefined && { jobId: filter.jobId }),
    ...(filter.jobGrowId !== undefined && { jobGrowId: filter.jobGrowId }),
    ...(filter.role !== undefined && { role: filter.role }),
    sample
  }
}

export async function requestJobStats<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  filter: SetStatsFilter
): Promise<z.infer<Schema>> {
  const searchParams = jobSearchParams(filter)

  return requestJson(path, schema, { searchParams })
}

// 날짜별 저장분은 표본 기준 없이 전직마다 한 벌만 저장해 sample을 보내지 않는다.
export async function requestJobSnapshotStats<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  { jobId, jobGrowId, role }: SkillStatsJob,
  snapshotDate: string
): Promise<z.infer<Schema>> {
  const searchParams = { jobId, jobGrowId, ...(role !== null && { role }), snapshotDate }

  return requestJson(path, schema, { searchParams })
}
