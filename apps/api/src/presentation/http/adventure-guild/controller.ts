import { type AccessLogEnv, recordAccessLogErrorCode } from '@dfragon/http-server'
import { Hono } from 'hono'
import type {
  AdventureGuildService,
  AdventureSettingsService
} from '#application/adventure-guild/index.js'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import { readQuery } from '#presentation/http/request-query.js'
import { parseActivityQuery, toAdventureCharactersResponse, toGuildMembersResponse } from './dto.js'
import {
  parseAdventureId,
  publicRefreshInput,
  toPublicCharacter,
  toPublicWeeklyResponse
} from './settings-dto.js'

export class AdventureGuildController {
  constructor(
    private readonly service: AdventureGuildService,
    private readonly settings: AdventureSettingsService | undefined,
    private readonly webOrigin: string | undefined
  ) {}

  routes(): Hono<AccessLogEnv> {
    const routes = new Hono<AccessLogEnv>()

    routes.get('/adventures/:adventureName/characters', async (c) => {
      const adventureName = c.req.param('adventureName')
      const characters =
        this.settings !== undefined ? await this.settings.legacyCharacters(adventureName) : []
      if (characters === null) {
        return c.notFound()
      }

      return c.json(toAdventureCharactersResponse(adventureName, characters))
    })

    routes.get('/guilds/:guildId', async (c) => {
      const guildId = c.req.param('guildId')
      const guild = await this.service.guild(guildId)

      return c.json(toGuildMembersResponse(guildId, guild))
    })

    const settings = this.settings
    if (settings !== undefined) {
      routes.get('/public/adventures/by-name/:adventureName', async (c) => {
        const adventureName = c.req.param('adventureName')
        const link =
          adventureName.length > 40 || adventureName.includes('\0')
            ? null
            : await settings.publicLinkForName(adventureName)
        if (link === null) {
          return c.json(
            {
              error: {
                code: 'ADVENTURE_NOT_FOUND',
                message: '존재하지 않는 모험단입니다. 모험단명을 확인해 주세요.'
              }
            },
            404
          )
        }
        const adventureId = link.adventureId.toString()

        return c.json({ ...link, adventureId })
      })

      routes.get('/public/adventures/by-character/:serverId/:characterId', async (c) => {
        const { serverId, characterId } = parseCharacterIdentity(
          c.req.param('serverId'),
          c.req.param('characterId')
        )
        const link = await settings.publicLinkForCharacter(serverId, characterId)
        if (link === null) {
          return c.notFound()
        }
        const adventureId = link.adventureId.toString()

        return c.json({ ...link, adventureId })
      })

      routes.get('/public/adventures/:adventureId/characters', async (c) => {
        const id = parseAdventureId(c.req.param('adventureId'))
        const result = await settings.publicCharacters(id)
        if (result === null) {
          return c.notFound()
        }
        const adventureId = result.adventureId.toString()
        const characters = result.characters.map(toPublicCharacter)

        return c.json({ adventureId, adventureName: result.adventureName, characters })
      })

      routes.get('/public/adventures/:adventureId/weekly', async (c) => {
        c.header('Cache-Control', 'no-store')
        const id = parseAdventureId(c.req.param('adventureId'))
        const result = await settings.publicWeekly(id)
        if (result === null) {
          return c.notFound()
        }

        return c.json(toPublicWeeklyResponse(result))
      })

      routes.get('/public/adventures/:adventureId/refresh', async (c) => {
        c.header('Cache-Control', 'no-store')
        const id = parseAdventureId(c.req.param('adventureId'))
        const pending = await settings.publicAdventureRefreshPending(id)

        return c.json({ pending })
      })

      routes.post('/public/adventures/:adventureId/refresh', async (c) => {
        c.header('Cache-Control', 'no-store')
        if (this.webOrigin === undefined || c.req.header('Origin') !== this.webOrigin) {
          const code = 'ADVENTURE_ORIGIN_REQUIRED'
          recordAccessLogErrorCode(c, code)

          return c.json({ error: { code } }, 403)
        }
        const input = publicRefreshInput.safeParse(await c.req.json().catch(() => null))
        if (!input.success) {
          throw new CharacterDetailFailure('query')
        }
        const id = parseAdventureId(c.req.param('adventureId'))
        await settings.refreshPublicAdventure(id)

        return c.json({ accepted: true })
      })

      routes.get('/public/adventures/:adventureId/activity', async (c) => {
        c.header('Cache-Control', 'no-store')
        const id = parseAdventureId(c.req.param('adventureId'))
        const { season } = parseActivityQuery(readQuery(c))
        const activity = await settings.publicActivity(id, season)
        if (activity === null) {
          return c.notFound()
        }

        return c.json(activity)
      })
    }

    return routes
  }
}
