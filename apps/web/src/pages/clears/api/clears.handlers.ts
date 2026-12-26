import { delay, HttpResponse, http } from 'msw'
import type { ClearStats } from '#entities/ranking'
import { CLEAR_STATS_PATH } from './clear-archive'
import {
  storyClearContentStats,
  storyClearOverview,
  storyClearStats,
  storyNightmareClearStats
} from './clears.fixture'

export const CLEAR_STATS_URL = `*${CLEAR_STATS_PATH}`
export const CLEAR_OVERVIEW_URL = /\/closed\/archive\/overview-(\d{4}-\d{2}-\d{2})\.v1\.json$/
export const CLEAR_CONTENT_STATS_URL = /\/closed\/archive\/([^/]+)-(\d{4}-\d{2}-\d{2})\.v1\.json$/

function storyHandlers(stats: ClearStats) {
  return [
    http.get(CLEAR_STATS_URL, () => HttpResponse.json(stats)),
    http.get<{ 0: string }>(CLEAR_OVERVIEW_URL, ({ params }) =>
      HttpResponse.json(storyClearOverview(params[0]))
    ),
    http.get<{ 0: string; 1: string }>(CLEAR_CONTENT_STATS_URL, ({ params }) => {
      const content = decodeURIComponent(params[0])

      return HttpResponse.json(storyClearContentStats(content, params[1], stats))
    })
  ]
}

const stats = storyHandlers(storyClearStats)
const nightmare = storyHandlers(storyNightmareClearStats)
const loading = [CLEAR_STATS_URL, CLEAR_OVERVIEW_URL, CLEAR_CONTENT_STATS_URL].map((url) =>
  http.get(url, async () => {
    await delay('infinite')
  })
)

export const clearStatsHandlers = { stats, nightmare, loading }
