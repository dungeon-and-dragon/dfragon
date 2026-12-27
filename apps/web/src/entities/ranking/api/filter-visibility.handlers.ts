import { delay, HttpResponse, http } from 'msw'
import { API_BASE_URL } from '#shared/api/dfragon-api'
import type { FilterVisibilityChoice } from './useFilterVisibility'

export const FILTER_VISIBILITY_URL = `${API_BASE_URL}/rankings/filter-visibility`

export const filterVisibilityHandlers = {
  choices: (choices: readonly FilterVisibilityChoice[]) =>
    http.get(FILTER_VISIBILITY_URL, () => HttpResponse.json({ choices })),
  loading: http.get(FILTER_VISIBILITY_URL, async () => {
    await delay('infinite')
  }),
  failure: http.get(FILTER_VISIBILITY_URL, () =>
    HttpResponse.json({ error: { code: 'INTERNAL_SERVER_ERROR' } }, { status: 500 })
  )
}
