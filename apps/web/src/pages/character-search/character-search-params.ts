import { z } from 'zod'
import type { CharacterSearchQuery } from '#entities/character'
import { ALL_CHARACTER_SERVERS, characterSearchServerOptions } from '#shared/config/server-options'

const searchSchema = z.object({
  characterName: z.string().trim().catch(''),
  serverId: z
    .string()
    .refine((serverId) => characterSearchServerOptions.some((server) => server.id === serverId))
    .catch(ALL_CHARACTER_SERVERS)
})

export function parseCharacterSearch(search: Record<string, unknown>): CharacterSearchQuery {
  return searchSchema.parse(search)
}

export function parseCharacterSearchEntry(search: Record<string, unknown>): CharacterSearchEntry {
  if (Object.hasOwn(search, 'adventureName')) {
    const adventureName =
      typeof search.adventureName === 'string' ? search.adventureName.trim() : ''

    return { adventureName }
  }

  if (!Object.hasOwn(search, 'characterName') && !Object.hasOwn(search, 'serverId')) {
    return {}
  }

  return parseCharacterSearch(search)
}

export type CharacterSearchEntry =
  | (CharacterSearchQuery & { adventureName?: never })
  | { adventureName: string; characterName?: never; serverId?: never }
  | { adventureName?: never; characterName?: never; serverId?: never }
