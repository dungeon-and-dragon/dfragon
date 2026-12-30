import { Hono } from 'hono'
import type { RankingStatsService } from '#application/ranking-stats/index.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { readQuery } from '#presentation/http/request-query.js'
import {
  fameRankingQuery,
  itemStatsQuery,
  patchSkillVisibilityQuery,
  setStatsQuery,
  skillStatsQuery,
  toFameRankingResponse,
  toItemStatsResponse,
  toSetStatsResponse,
  toSkillStatsResponse
} from './dto.js'

export class RankingStatsController {
  constructor(private readonly service: RankingStatsService) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/rankings/fame', async (c) => {
      const filter = fameRankingQuery.safeParse(readQuery(c))

      if (!filter.success) {
        throw new CharacterDetailFailure('query')
      }

      const { page, ...rankingFilter } = filter.data
      const ranking = await this.service.fameRanking(rankingFilter, page)

      return c.json(toFameRankingResponse(ranking))
    })

    routes.get('/rankings/filter-visibility', async (c) => {
      const choices = await this.service.shownSearchFilters()

      return c.json({ choices })
    })

    routes.get('/stats/settings', async (c) => c.json(await this.service.statsSettings()))

    routes.get('/stats/skills', async (c) => {
      const job = skillStatsQuery.safeParse(readQuery(c))

      if (!job.success) {
        throw new CharacterDetailFailure('query')
      }

      const { jobId, jobGrowId } = job.data
      const [{ snapshot, topCount }, levelCaps] = await Promise.all([
        this.service.skillStats(job.data),
        this.service.skillLevelCaps({ jobId, jobGrowId })
      ])

      return c.json(toSkillStatsResponse(snapshot, levelCaps, topCount))
    })

    routes.get('/stats/skills/patch-visibility', async (c) => {
      const grow = patchSkillVisibilityQuery.safeParse(readQuery(c))

      if (!grow.success) {
        throw new CharacterDetailFailure('query')
      }

      const visibility = await this.service.patchSkillVisibility(grow.data)

      return c.json(visibility)
    })

    routes.get('/stats/sets', async (c) => {
      const query = setStatsQuery.safeParse(readQuery(c))

      if (!query.success) {
        throw new CharacterDetailFailure('query')
      }

      const adoption = await this.service.setStats(query.data)

      return c.json(toSetStatsResponse(adoption))
    })

    routes.get('/stats/items', async (c) => {
      const query = itemStatsQuery.safeParse(readQuery(c))

      if (!query.success) {
        throw new CharacterDetailFailure('query')
      }

      const adoption = await this.service.itemStats(query.data)

      return c.json(toItemStatsResponse(adoption))
    })

    return routes
  }
}
