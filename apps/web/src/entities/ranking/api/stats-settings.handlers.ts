import {
  DEFAULT_STATS_SETTINGS,
  type PublicStatsSettings,
  publicStatsSettingsSchema
} from '@dfragon/lib/stats-settings'
import { HttpResponse, http } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'

export const STATS_SETTINGS_URL = `${API_BASE_URL}/stats/settings`

export function statsSettingsHandler(overrides: Partial<PublicStatsSettings> = {}) {
  const settings = publicStatsSettingsSchema.parse({ ...DEFAULT_STATS_SETTINGS, ...overrides })

  return http.get(STATS_SETTINGS_URL, () => HttpResponse.json(settings))
}
