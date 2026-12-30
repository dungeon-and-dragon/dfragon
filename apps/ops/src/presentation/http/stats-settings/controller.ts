import { Hono } from 'hono'
import type { StatsSettingService } from '#application/stats-settings/index.js'
import { OpsFailure } from '#domain/failure.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { changeBody } from './dto.js'

export class StatsSettingController {
  constructor(private readonly service: StatsSettingService) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/', async (c) => c.json(await this.service.read()))

    routes.patch('/', async (c) => {
      const request = changeBody.safeParse(await readJsonBody(c))
      if (!request.success) {
        throw new OpsFailure('request')
      }

      return c.json(await this.service.update(request.data))
    })

    return routes
  }
}
