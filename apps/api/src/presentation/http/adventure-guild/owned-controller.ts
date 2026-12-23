import { type AccessLogEnv, recordAccessLogErrorCode } from '@dfragon/http-server'
import { type Context, Hono } from 'hono'
import type { AccountService } from '#application/account/index.js'
import type { AdventureSettingsService } from '#application/adventure-guild/index.js'
import { AdventureAccessFailure } from '#domain/adventure-guild/index.js'
import { toCharacterRow } from '#domain/character-row.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { authenticateAccount } from '#presentation/http/account-session.js'
import { characterFailureResponse } from '#presentation/http/character-failures.js'
import { readQuery } from '#presentation/http/request-query.js'
import {
  activityQuery,
  equipmentQuery,
  parseSeason,
  parseTimelineQuery,
  toAdventureEquipmentResponse,
  toAdventureWeeklyResponse
} from './dto.js'
import {
  accountInput,
  characterOrderInput,
  charactersInput,
  orderInput,
  parseAdventureId,
  settingsInput
} from './settings-dto.js'

const failures = {
  notFound: [404, 'OWNED_ADVENTURE_NOT_FOUND', '관리 권한이 있는 모험단을 찾지 못했습니다.'],
  needsVerification: [409, 'ADVENTURE_REVERIFICATION_REQUIRED', '이 모험단을 다시 인증해 주세요.'],
  invalidSelection: [
    400,
    'INVALID_ADVENTURE_SELECTION',
    '모험단과 캐릭터 목록을 다시 확인해 주세요.'
  ],
  accountMissing: [401, 'ACCOUNT_SESSION_REQUIRED', 'Discord로 로그인해 주세요.']
} as const

type ScopeAction = Parameters<AdventureSettingsService['withOwned']>[2]

export class OwnedAdventureController {
  constructor(
    private readonly settings: AdventureSettingsService,
    private readonly accounts: AccountService,
    private readonly webOrigin: string
  ) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()
    routes.use('*', async (c, next) => {
      c.header('Cache-Control', 'no-store')
      if (c.req.method === 'HEAD') {
        return c.notFound()
      }

      if (c.req.method === 'POST' && c.req.header('Origin') !== this.webOrigin) {
        const code = 'ACCOUNT_ORIGIN_REQUIRED'
        recordAccessLogErrorCode(c, code)

        return c.json({ error: { code } }, 403)
      }

      await next()
    })
    routes.onError((error, c) => {
      if (error instanceof AdventureAccessFailure) {
        const [status, code, message] = failures[error.kind]
        recordAccessLogErrorCode(c, code)

        return c.json({ error: { code, message } }, status)
      }
      const failure = characterFailureResponse(error)
      recordAccessLogErrorCode(c, failure.body.error.code)

      return c.json(failure.body, failure.status)
    })

    routes.get('/', async (c) => {
      const accountId = await this.requireAccount(c)
      const settings = await this.settings.listOwned(accountId)
      const adventures = settings.map(({ adventureId, ...adventure }) => {
        const id = adventureId.toString()

        return { adventureId: id, ...adventure }
      })

      return c.json({ adventures })
    })

    routes.get('/:adventureId/characters', (c) =>
      this.readOwned(c, async ({ adventureName, readCharacters }) => {
        const { characters: stored, customOrder } = await readCharacters()
        const characters = stored.map(
          ({ equipmentSet, oathSet, visible, weekly, ...character }) => {
            const row = toCharacterRow(character)

            return { ...row, equipmentSet, oathSet, visible, weekly }
          }
        )

        return c.json({ adventureName, characters, customOrder })
      })
    )

    routes.get('/:adventureId/weekly', async (c) => {
      const accountId = await this.requireAccount(c)
      const id = parseAdventureId(c.req.param('adventureId'))

      return this.settings.withOwned(accountId, id, async ({ service, adventureName }) => {
        const weekly = await service.adventureWeekly(id)

        return c.json(toAdventureWeeklyResponse(adventureName, weekly))
      })
    })

    routes.get('/:adventureId/equipment', (c) =>
      this.readOwned(c, async ({ service, adventureId, adventureName }) => {
        const parsed = equipmentQuery.safeParse(readQuery(c))
        if (!parsed.success) {
          throw new CharacterDetailFailure('query')
        }
        const { server, set } = parsed.data
        const equipment = await service.adventureEquipment(adventureId, {
          serverId: server,
          setItemId: set
        })

        return c.json(toAdventureEquipmentResponse(adventureName, equipment))
      })
    )

    routes.get('/:adventureId/timeline', (c) =>
      this.readOwned(c, async ({ service, adventureId }) => {
        const query = parseTimelineQuery(readQuery(c))
        const timeline = await service.adventureTimeline(adventureId, query)

        return c.json(timeline)
      })
    )

    routes.get('/:adventureId/activity', (c) =>
      this.readOwned(c, async ({ service, adventureId }) => {
        const parsed = activityQuery.safeParse(readQuery(c))
        if (!parsed.success) {
          throw new CharacterDetailFailure('query')
        }
        const activity = await service.adventureActivity(adventureId, parsed.data.season)

        return c.json(activity)
      })
    )

    routes.get('/:adventureId/activity/seasons/:season/days', (c) =>
      this.readOwned(c, async ({ service, adventureId }) => {
        const season = parseSeason(c.req.param('season'))
        const days = await service.adventureSeasonDays(adventureId, season)

        return c.json(days)
      })
    )

    routes.get('/:adventureId/refresh', (c) =>
      this.readOwned(c, async ({ service, adventureId }) => {
        const pending = await service.adventureRefreshPending(adventureId)

        return c.json({ pending })
      })
    )

    routes.post('/:adventureId/refresh', async (c) => {
      const accountId = await this.readPostAccount(c)
      const id = parseAdventureId(c.req.param('adventureId'))

      return this.settings.withOwned(accountId, id, async ({ service }) => {
        await service.refreshAdventure(id)

        return c.json({ accepted: true })
      })
    })

    routes.post('/:adventureId/activity/seasons/:season/backfill', async (c) => {
      const accountId = await this.readPostAccount(c)
      const id = parseAdventureId(c.req.param('adventureId'))

      return this.settings.withOwned(accountId, id, async ({ service }) => {
        const season = parseSeason(c.req.param('season'))
        const backfill = await service.adventureSeasonBackfill(id, season)

        return c.json(backfill)
      })
    })

    routes.post('/order', async (c) => {
      const input = orderInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new AdventureAccessFailure('invalidSelection')
      }
      const accountId = await this.requireAccount(c, input.data.accountId)
      await this.settings.reorder(accountId, input.data.adventureIds)

      return c.body(null, 204)
    })

    routes.post('/:adventureId/settings', async (c) => {
      const input = settingsInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new AdventureAccessFailure('invalidSelection')
      }
      const { accountId: expectedId, defaultWeekly: _defaultWeekly, ...patch } = input.data
      const accountId = await this.requireAccount(c, expectedId)
      const adventureId = parseAdventureId(c.req.param('adventureId'))
      await this.settings.updateSettings(accountId, adventureId, patch)

      return c.body(null, 204)
    })

    routes.post('/:adventureId/characters/order', async (c) => {
      const input = characterOrderInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new AdventureAccessFailure('invalidSelection')
      }
      const accountId = await this.requireAccount(c, input.data.accountId)
      const adventureId = parseAdventureId(c.req.param('adventureId'))
      await this.settings.reorderCharacters(accountId, adventureId, input.data.characters)

      return c.body(null, 204)
    })

    routes.post('/:adventureId/characters', async (c) => {
      const input = charactersInput.safeParse(await c.req.json().catch(() => null))
      if (!input.success) {
        throw new AdventureAccessFailure('invalidSelection')
      }
      const { accountId: expectedId, weekly: _weekly, ...patch } = input.data
      const accountId = await this.requireAccount(c, expectedId)
      const adventureId = parseAdventureId(c.req.param('adventureId'))
      await this.settings.updateCharacters(accountId, adventureId, patch)

      return c.body(null, 204)
    })

    routes.post('/:adventureId/unlink', async (c) => {
      const accountId = await this.readPostAccount(c)
      const adventureId = parseAdventureId(c.req.param('adventureId'))
      await this.settings.unlink(accountId, adventureId)

      return c.body(null, 204)
    })

    return routes
  }

  private async requireAccount(
    c: Context<AccessLogEnv>,
    expectedId = c.req.header('X-DFragon-Account-Id')
  ) {
    if (expectedId === undefined) {
      throw new AdventureAccessFailure('accountMissing')
    }
    const account = await authenticateAccount(c, this.accounts, expectedId)
    if (account === null) {
      throw new AdventureAccessFailure('accountMissing')
    }

    return account.id
  }

  private async readPostAccount(c: Context<AccessLogEnv>) {
    const input = accountInput.safeParse(await c.req.json().catch(() => null))
    if (!input.success) {
      throw new AdventureAccessFailure('invalidSelection')
    }

    return this.requireAccount(c, input.data.accountId)
  }

  private async readOwned<T extends Response>(
    c: Context<AccessLogEnv>,
    action: (scope: Parameters<ScopeAction>[0]) => Promise<T>
  ): Promise<T> {
    const accountId = await this.requireAccount(c)
    const id = parseAdventureId(c.req.param('adventureId'))

    return this.settings.withOwned(accountId, id, action)
  }
}
