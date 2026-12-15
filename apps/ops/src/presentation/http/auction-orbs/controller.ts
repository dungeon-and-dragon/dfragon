import { Hono } from 'hono'
import type { AuctionOrbService } from '#application/auction-orbs/index.js'
import { OpsFailure } from '#domain/failure.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { saveBody } from './dto.js'

export class AuctionOrbController {
  constructor(private readonly service: AuctionOrbService) {}

  routes(): Hono {
    const routes = new Hono()
    routes.get('/', async (c) => {
      const orbs = await this.service.read()

      return c.json({ orbs })
    })

    routes.post('/', async (c) => {
      const request = saveBody.safeParse(await readJsonBody(c))
      if (!request.success) {
        throw new OpsFailure('request')
      }
      const { id, ...input } = request.data
      const saved = await this.service.save(id, input)

      return c.json({ id: saved })
    })

    return routes
  }
}
