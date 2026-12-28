import { Hono } from 'hono'
import type { MemberService } from '#application/members/index.js'
import { OpsFailure } from '#domain/failure.js'
import { memberPageQuery, toMemberListResponse } from './dto.js'

export class MemberController {
  constructor(private readonly service: MemberService) {}

  routes(): Hono {
    const routes = new Hono()

    routes.get('/', async (c) => {
      const page = memberPageQuery.safeParse(c.req.queries('page'))

      if (!page.success) {
        throw new OpsFailure('request')
      }

      const memberList = await this.service.read(page.data)

      return c.json(toMemberListResponse(memberList))
    })

    return routes
  }
}
