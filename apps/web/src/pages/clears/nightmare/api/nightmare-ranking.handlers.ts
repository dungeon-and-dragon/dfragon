import { delay, HttpResponse, http } from 'msw'
import { nightmareRankingFixture } from './nightmare-ranking.fixture'
import { nightmareRankingUrl } from './useNightmareRanking'

const NIGHTMARE_RANKING_URL = nightmareRankingUrl()

export const nightmareRankingHandlers = {
  ranking: http.get(NIGHTMARE_RANKING_URL, () => HttpResponse.json(nightmareRankingFixture)),
  notUploaded: http.get(NIGHTMARE_RANKING_URL, () => new HttpResponse(null, { status: 404 })),
  loading: http.get(NIGHTMARE_RANKING_URL, async () => {
    await delay('infinite')
  })
}
