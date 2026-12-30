import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import type { AmplifyPriceService } from '#application/amplify-prices/index.js'
import type { AmplifyPricesResponse } from './dto.js'
import { amplifyPriceFailureResponse } from './failures.js'

export class AmplifyPriceController {
  constructor(private readonly service: AmplifyPriceService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(amplifyPriceFailureResponse))

    routes.get('/amplify-prices', async (c) => {
      const prices: AmplifyPricesResponse = await this.service.get()

      return c.json(prices)
    })

    return routes
  }
}
