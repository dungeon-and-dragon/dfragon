import type { AccessLogEnv } from '@dfragon/http-server'
import { NEOPLE_ITEM_ID_PATTERN } from '@dfragon/lib'
import { AVATAR_LOOK_SLOTS } from '@dfragon/lib/avatar-look'
import type { Context } from 'hono'
import { z } from 'zod'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import {
  type CharacterIdentity,
  parseCharacterIdentity
} from '@dfragon/server-core/domain/character-identity.js'

export type DetailContext = Context<AccessLogEnv, '/:serverId/:characterId'>

export function readIdentity(c: DetailContext): CharacterIdentity {
  return parseCharacterIdentity(c.req.param('serverId'), c.req.param('characterId'))
}

const avatarPriceIds = z
  .array(z.string().regex(NEOPLE_ITEM_ID_PATTERN))
  .min(1)
  .max(AVATAR_LOOK_SLOTS.length)

export function readAvatarPriceIds(param: string | undefined): string[] {
  const parsed = avatarPriceIds.safeParse(param?.split(','))
  if (!parsed.success) {
    throw new CharacterDetailFailure('query')
  }

  return parsed.data
}
