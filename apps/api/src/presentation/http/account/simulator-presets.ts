import { type AccessLogEnv, recordAccessLogErrorCode } from '@dfragon/http-server'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { type Context, Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import type { AccountService, SimulatorPresetService } from '#application/account/index.js'
import { simulatorPresetChanges } from '#domain/equipment-simulation/index.js'
import { authenticateAccount } from '#presentation/http/account-session.js'
import { characterFailureResponse } from '#presentation/http/character-failures.js'
import { SIMULATION_BODY_LIMIT_BYTES } from '#presentation/http/equipment-simulation/index.js'
import { accountRequestInput } from './dto.js'

const slotNumber = z.enum(['1', '2', '3']).transform(Number)
const loneSurrogate = /\p{Surrogate}/u
const name = z
  .string()
  .trim()
  .refine(
    (value) => !loneSurrogate.test(value) && !value.includes('\0') && Array.from(value).length <= 20
  )
  .transform((value) => (value === '' ? null : value))
  .nullable()
const accountInput = accountRequestInput.strict()
const saveInput = accountInput
  .extend({ name: name.optional(), changes: simulatorPresetChanges })
  .transform(({ accountId, changes, name }) => ({
    accountId,
    change: { kind: 'save' as const, changes, name }
  }))
const renameInput = accountInput
  .extend({ name })
  .transform(({ accountId, name }) => ({ accountId, change: { kind: 'rename' as const, name } }))
const deleteInput = accountInput.transform(({ accountId }) => ({
  accountId,
  change: { kind: 'delete' as const }
}))

type RequestContext = Context<AccessLogEnv>

function failure(c: RequestContext, status: 400 | 401 | 403 | 404, code: string) {
  recordAccessLogErrorCode(c, code)

  return c.json({ error: { code } }, status)
}

function invalidRequest(c: RequestContext) {
  return failure(c, 400, 'INVALID_SIMULATOR_PRESET')
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text, (key, value: unknown) => {
      // Zod의 record는 이 키를 검사하기 전에 버린다.
      if (key === '__proto__') {
        throw new SyntaxError('Invalid preset key')
      }

      return value
    })
  } catch {
    return null
  }
}

const limitBody = bodyLimit({ maxSize: SIMULATION_BODY_LIMIT_BYTES, onError: invalidRequest })

export function simulatorPresetRoutes(
  presets: SimulatorPresetService,
  accounts: AccountService,
  webOrigin: string
) {
  const routes = new Hono<AccessLogEnv>()
  routes.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    if (c.req.method === 'HEAD') {
      return c.notFound()
    }

    if (c.req.method === 'POST' && c.req.header('Origin') !== webOrigin) {
      return failure(c, 403, 'ACCOUNT_ORIGIN_REQUIRED')
    }

    await next()
  })
  routes.onError((error, c) => {
    const { body, status } = characterFailureResponse(error)
    recordAccessLogErrorCode(c, body.error.code)

    return c.json(body, status)
  })

  async function scope(c: RequestContext, expectedId: string | undefined) {
    if (expectedId === undefined) {
      return null
    }
    const account = await authenticateAccount(c, accounts, expectedId)
    if (account === null) {
      return null
    }
    const identity = parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))

    return { accountId: account.id, ...identity }
  }

  routes.get('/:serverId/:characterId', async (c) => {
    const target = await scope(c, c.req.header('X-DFragon-Account-Id'))
    if (target === null) {
      return failure(c, 401, 'ACCOUNT_SESSION_REQUIRED')
    }
    const items = await presets.list(target)

    return c.json({ presets: items })
  })

  function write(schema: typeof saveInput | typeof renameInput | typeof deleteInput) {
    return async (c: RequestContext) => {
      const slot = slotNumber.safeParse(c.req.param('slotNo'))
      const body = parseBody(await c.req.text())
      const input = schema.safeParse(body)
      if (!slot.success || !input.success) {
        return invalidRequest(c)
      }
      const target = await scope(c, input.data.accountId)
      if (target === null) {
        return failure(c, 401, 'ACCOUNT_SESSION_REQUIRED')
      }
      const changed = await presets.change({ ...target, slotNo: slot.data }, input.data.change)
      if (!changed) {
        return failure(c, 404, 'SIMULATOR_PRESET_NOT_FOUND')
      }

      return c.body(null, 204)
    }
  }

  const path = '/:serverId/:characterId/:slotNo'
  routes.post(path, limitBody, write(saveInput))
  routes.post(`${path}/rename`, limitBody, write(renameInput))
  routes.post(`${path}/delete`, limitBody, write(deleteInput))

  return routes
}
