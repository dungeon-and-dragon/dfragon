import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import type { ConversionPriceService } from '#application/conversion-prices/index.js'
import type { ConversionPricesResponse } from './dto.js'
import { conversionPriceFailureResponse } from './failures.js'

export class ConversionPriceController {
  constructor(private readonly service: ConversionPriceService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(conversionPriceFailureResponse))

    routes.get('/conversion-prices', async (c) => {
      const prices: ConversionPricesResponse = await this.service.get()

      return c.json(prices)
    })

    return routes
  }
}
