import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { Hono } from 'hono'
import type { WorldBossRankingsService } from '#application/world-boss-rankings/index.js'
import { readQuery } from '#presentation/http/request-query.js'
import { worldBossRankingsQuery } from './dto.js'

export class WorldBossRankingsController {
  constructor(private readonly service: WorldBossRankingsService) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/rankings', async (c) => {
      const query = worldBossRankingsQuery.safeParse(readQuery(c))

      if (!query.success) {
        throw new CharacterDetailFailure('query')
      }

      return c.json(await this.service.rankings(query.data))
    })

    return routes
  }
}
