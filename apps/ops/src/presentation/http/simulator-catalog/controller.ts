import { Hono } from 'hono'
import type { SimulatorCatalogService } from '#application/simulator-catalog/index.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { parseCatalogItem, validateSeedBody } from './dto.js'

export function simulatorCatalogRoutes(service: SimulatorCatalogService): Hono {
  const routes = new Hono()

  routes.get('/', async (c) => c.json({ items: await service.list() }))
  routes.post('/', async (c) => {
    const input = parseCatalogItem(await readJsonBody(c))

    return c.json({ id: await service.save(input) })
  })
  routes.post('/seed', async (c) => {
    validateSeedBody(await readJsonBody(c))

    return c.json({ added: await service.seed() })
  })

  return routes
}
