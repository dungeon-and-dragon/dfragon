import type { AccessLogEnv } from '@dfragon/http-server'
import { Hono } from 'hono'
import type {
  AdventureGuildService,
  AdventureSettingsService
} from '#application/adventure-guild/index.js'
import { parseCharacterIdentity } from '@dfragon/server-core/domain/character-identity.js'
import { toAdventureCharactersResponse, toGuildMembersResponse } from './dto.js'
import { parseAdventureId, toPublicCharacter } from './settings-dto.js'

export class AdventureGuildController {
  constructor(
    private readonly service: AdventureGuildService,
    private readonly settings?: AdventureSettingsService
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
    }

    return routes
  }
}
