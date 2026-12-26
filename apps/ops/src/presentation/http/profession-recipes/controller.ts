import { Hono } from 'hono'
import type { ProfessionRecipeService } from '#application/profession-recipes/index.js'
import { OpsFailure } from '#domain/failure.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { batchBody, changeBody, recipeKeySchema, toProfessionRecipeResponse } from './dto.js'

export class ProfessionRecipeController {
  readonly #service: ProfessionRecipeService

  constructor(service: ProfessionRecipeService) {
    this.#service = service
  }

  routes(): Hono {
    const routes = new Hono()

    routes.get('/', async (c) => {
      const rows = await this.#service.read()
      const recipes = rows.map(toProfessionRecipeResponse)

      return c.json({ recipes })
    })

    routes.patch('/:recipeKey', async (c) => {
      const key = recipeKeySchema.safeParse(c.req.param('recipeKey'))
      const body = changeBody.safeParse(await readJsonBody(c))

      if (!key.success || !body.success) {
        throw new OpsFailure('request')
      }

      const [row] = await this.#service.save([{ recipeKey: key.data, shown: body.data.shown }])

      return c.json(toProfessionRecipeResponse(row))
    })

    routes.patch('/', async (c) => {
      const body = batchBody.safeParse(await readJsonBody(c))

      if (!body.success) {
        throw new OpsFailure('request')
      }

      const rows = await this.#service.save(body.data.updates)
      const recipes = rows.map(toProfessionRecipeResponse)

      return c.json({ recipes })
    })

    return routes
  }
}
