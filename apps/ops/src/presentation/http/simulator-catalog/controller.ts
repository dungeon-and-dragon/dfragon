import { isRareArtifact } from '@dfragon/lib/simulator-catalog'
import { Hono } from 'hono'
import type { SimulatorCatalogService } from '#application/simulator-catalog/index.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { parseCatalogItem, validateSeedBody } from './dto.js'

export function simulatorCatalogRoutes(service: SimulatorCatalogService): Hono {
  const routes = new Hono()

  routes.get('/', async (c) => {
    const items = await service.list()
    // 이전 운영 화면은 레어 아티팩트가 하나라도 있으면 카탈로그 전체를 읽지 못한다.
    if (c.req.query('includeRareArtifacts') !== 'true') {
      return c.json({ items: items.filter((item) => !isRareArtifact(item)) })
    }

    return c.json({ items })
  })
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
