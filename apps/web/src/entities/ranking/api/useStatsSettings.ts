import {
  DEFAULT_STATS_SETTINGS,
  type PublicStatsSettings,
  publicStatsSettingsSchema
} from '@dfragon/lib/stats-settings'
import { useQuery } from '@tanstack/react-query'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'

const requestJson = createJsonRequest(dfragonHttp, API_BASE_URL)
const defaultSettings = publicStatsSettingsSchema.parse(DEFAULT_STATS_SETTINGS)

export function useStatsSettings(): PublicStatsSettings {
  const { data, isSuccess } = useQuery({
    queryKey: ['stats-settings'],
    queryFn: ({ signal }) => requestJson('/stats/settings', publicStatsSettingsSchema, { signal }),
    staleTime: 0
  })

  if (isSuccess) {
    return data
  }

  return defaultSettings
}
