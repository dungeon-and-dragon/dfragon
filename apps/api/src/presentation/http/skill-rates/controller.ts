import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import type { SkillRatesService } from '#application/skill-rates/index.js'
import type { SkillRates } from '#domain/skill-rates/index.js'
import { characterFailureResponse } from '#presentation/http/character-failures.js'
import { respondUnlessDisconnected } from '#presentation/http/disconnected-request.js'

export interface SkillRatesResponse {
  skillRates: SkillRates | null
}

export class SkillRatesController {
  constructor(private readonly service: SkillRatesService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(characterFailureResponse))

    routes.get('/:serverId/:characterId/skill-rates', async (c) => {
      const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))

      return respondUnlessDisconnected(c, async (signal) => {
        const skillRates = await this.service.rates(identity, signal)
        const response: SkillRatesResponse = { skillRates }

        return c.json(response)
      })
    })

    return routes
  }
}
