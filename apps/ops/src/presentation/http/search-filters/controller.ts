import { Hono } from 'hono'
import type { SearchFilterService } from '#application/search-filters/index.js'
import { OpsFailure } from '#domain/failure.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { changeBody } from './dto.js'

export class SearchFilterController {
  constructor(private readonly service: SearchFilterService) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/', async (c) => {
      const choices = await this.service.read()

      return c.json({ choices })
    })

    routes.patch('/', async (c) => {
      const body = changeBody.safeParse(await readJsonBody(c))

      if (!body.success) {
        throw new OpsFailure('request')
      }

      const changed = await this.service.change(body.data)

      return c.json(changed)
    })

    return routes
  }
}
