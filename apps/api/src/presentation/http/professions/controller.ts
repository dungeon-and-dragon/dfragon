import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { ProfessionsService } from '#application/professions/index.js'
import { ProfessionFailure } from '#domain/professions/index.js'
import { professionPricesInput, recipeViewInput } from './dto.js'
import { professionFailureResponse } from './failures.js'

const MAX_PRICE_BODY_BYTES = 64 * 1024
const MAX_RECIPE_VIEW_BODY_BYTES = 1024
const limitPriceBody = bodyLimit({
  maxSize: MAX_PRICE_BODY_BYTES,
  onError: () => {
    throw new ProfessionFailure('request')
  }
})
const limitRecipeViewBody = bodyLimit({
  maxSize: MAX_RECIPE_VIEW_BODY_BYTES,
  onError: () => {
    throw new ProfessionFailure('recipeViewRequest')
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

    routes.post('/professions/recipe-views', limitRecipeViewBody, async (c) => {
      const contentType = c.req.header('content-type')?.split(';')[0]?.trim().toLowerCase()

      if (contentType !== 'application/json') {
        throw new ProfessionFailure('recipeViewRequest')
      }

      const input = recipeViewInput.safeParse(await c.req.json().catch(() => null))

      if (!input.success) {
        throw new ProfessionFailure('recipeViewRequest')
      }

      await this.service.recordRecipeView(input.data.recipeKey)

      return c.body(null, 204)
    })

    routes.post('/items/profession-prices', limitPriceBody, async (c) => {
      const input = professionPricesInput.safeParse(await c.req.json().catch(() => null))

      if (!input.success) {
        throw new ProfessionFailure('request')
      }

      return c.json(await this.service.getPrices(input.data.itemKeys))
    })

    return routes
  }
}
