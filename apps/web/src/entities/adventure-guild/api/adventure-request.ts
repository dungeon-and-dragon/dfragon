import type { z } from 'zod'
import { SearchHttpFailure } from '#shared/api/api-error'
import { createJsonRequest } from '#shared/api/json-request'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import {
  type ActivitySeason,
  activitySeasonSchema
} from '#entities/adventure-guild/model/adventure-activity'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)

type JsonRequestOptions = Parameters<typeof requestJson>[2]

export async function requestAdventureJson<Schema extends z.ZodType>(
  adventureName: string,
  path: string,
  schema: Schema,
  options?: JsonRequestOptions
): Promise<z.infer<Schema>> {
  if (adventureName.trim() === '') {
    throw new SearchHttpFailure('INVALID_SEARCH_QUERY')
  }

  return requestJson(`/adventures/${encodeURIComponent(adventureName)}${path}`, schema, options)
}

export function requestSeasonBackfill(
  adventureName: string,
  season: number,
  signal?: AbortSignal
): Promise<ActivitySeason> {
  return requestAdventureJson(
    adventureName,
    `/activity/seasons/${season}/backfill`,
    activitySeasonSchema,
    { method: 'post', signal }
  )
}
