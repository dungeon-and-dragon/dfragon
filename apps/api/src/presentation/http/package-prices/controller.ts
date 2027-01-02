import { type AccessLogEnv, createFailureHandler } from '@dfragon/http-server'
import { Hono } from 'hono'
import type { PackagePricesService } from '#application/package-prices/index.js'
import { PackagePriceFailure, packageRevision, packageSlug } from '#domain/package-prices/index.js'
import { packagePriceFailureResponse } from './failures.js'

export class PackagePricesController {
  readonly #service: PackagePricesService

  constructor(service: PackagePricesService) {
    this.#service = service
  }

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(createFailureHandler(packagePriceFailureResponse))
    routes.get('/:slug/:source{prices|snapshot|history}', async (c) => {
      const query = new URL(c.req.url).searchParams
      const slug = packageSlug.safeParse(c.req.param('slug'))
      const revision = packageRevision.safeParse(query.get('revision'))

      if (query.size !== 1 || !slug.success || !revision.success) {
        throw new PackagePriceFailure('request')
      }

      const source = c.req.param('source')

      if (source === 'snapshot') {
        return c.json(await this.#service.getSnapshot(slug.data, revision.data))
      }

      if (source === 'history') {
        return c.json(await this.#service.getHistory(slug.data, revision.data))
      }

      return c.json(await this.#service.getPrices(slug.data, revision.data))
    })

    return routes
  }
}
