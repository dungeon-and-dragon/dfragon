import { type AccessLogEnv, createFailureHandler, type FailureResponse } from '@dfragon/http-server'
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { SkillCodeFailure, type SkillCodeService } from '#application/skill-codes/index.js'

const request = z.strictObject({ code: z.string().min(1) })
const MAX_CODE_LENGTH = 800
const limitBody = bodyLimit({
  // JSON에서 문자 하나가 여섯 바이트로 이스케이프될 수 있다.
  maxSize: 8 * 1024,
  onError: () => {
    throw new SkillCodeFailure('CODE_TOO_LARGE')
  }
})

const failures: Record<SkillCodeFailure['kind'], FailureResponse> = {
  INVALID_REQUEST: { status: 400, body: { error: { code: 'SKILL_CODE_INVALID_REQUEST' } } },
  CODE_TOO_LARGE: { status: 400, body: { error: { code: 'SKILL_CODE_TOO_LARGE' } } },
  UNSUPPORTED_VERSION: { status: 400, body: { error: { code: 'SKILL_CODE_UNSUPPORTED_VERSION' } } },
  INVALID_FORMAT: { status: 400, body: { error: { code: 'SKILL_CODE_INVALID_FORMAT' } } },
  DECODER_UNAVAILABLE: { status: 503, body: { error: { code: 'SKILL_CODE_DECODER_UNAVAILABLE' } } }
}

export class SkillCodeController {
  constructor(private readonly service: SkillCodeService) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.onError(
      createFailureHandler((error) => {
        const kind = error instanceof SkillCodeFailure ? error.kind : 'DECODER_UNAVAILABLE'

        return failures[kind]
      })
    )
    routes.post('/decode', limitBody, async (c) => {
      const input = request.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new SkillCodeFailure('INVALID_REQUEST')
      }

      if (input.data.code.length > MAX_CODE_LENGTH) {
        throw new SkillCodeFailure('CODE_TOO_LARGE')
      }

      return c.json(await this.service.decode(input.data.code))
    })

    return routes
  }
}
