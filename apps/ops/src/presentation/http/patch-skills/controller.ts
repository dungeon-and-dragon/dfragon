import { Hono } from 'hono'
import type { PatchSkillService } from '#application/patch-skills/index.js'
import { OpsFailure } from '#domain/failure.js'
import { readJsonBody } from '#presentation/http/json-request.js'
import { levelCapBody, skillListQuery, toPatchSkillListResponse, visibilityBody } from './dto.js'

export class PatchSkillController {
  constructor(private readonly service: PatchSkillService) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/', async (c) => {
      const query = skillListQuery.safeParse(c.req.query())

      if (!query.success) {
        throw new OpsFailure('request')
      }

      const list = await this.service.readSkills(query.data)

      return c.json(toPatchSkillListResponse(list))
    })

    routes.put('/visibility', async (c) => {
      const request = visibilityBody.safeParse(await readJsonBody(c))

      if (!request.success) {
        throw new OpsFailure('request')
      }

      await this.service.changeVisibility(request.data)

      return c.body(null, 204)
    })

    routes.put('/level-cap', async (c) => {
      const request = levelCapBody.safeParse(await readJsonBody(c))

      if (!request.success) {
        throw new OpsFailure('request')
      }

      await this.service.changeLevelCap(request.data)

      return c.body(null, 204)
    })

    return routes
  }
}
