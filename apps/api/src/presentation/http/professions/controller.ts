import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { ProfessionsService } from '#application/professions/index.js'
import { ProfessionFailure } from '#domain/professions/index.js'
import { professionPricesInput } from './dto.js'
import { professionFailureResponse } from './failures.js'

const MAX_PRICE_BODY_BYTES = 64 * 1024
const limitBody = bodyLimit({
  maxSize: MAX_PRICE_BODY_BYTES,
  onError: () => {
    throw new ProfessionFailure('request')
  }
})

export class ProfessionsController {
  constructor(private readonly service: ProfessionsService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(professionFailureResponse))

    routes.get('/professions/visible-recipes', async (c) =>
      c.json(await this.service.visibleRecipes())
    )

    routes.post('/items/profession-prices', limitBody, async (c) => {
      const input = professionPricesInput.safeParse(await c.req.json().catch(() => null))

      if (!input.success) {
        throw new ProfessionFailure('request')
      }

      return c.json(await this.service.getPrices(input.data.itemKeys))
    })

    return routes
  }
}
