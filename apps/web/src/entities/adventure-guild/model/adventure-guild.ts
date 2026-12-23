import { z } from 'zod'
import { characterSetsShape, storedCharacterSchema } from '#entities/ranking/@x/adventure-guild'

export const guildSchema = z.object({
  guildId: z.string(),
  guildName: z.string().nullable(),
  memberCount: z.number().int().nonnegative(),
  members: z.array(storedCharacterSchema)
})

export type Guild = z.infer<typeof guildSchema>

export const adventureCharactersSchema = z.object({
  adventureName: z.string(),
  characters: z.array(storedCharacterSchema.extend(characterSetsShape))
})

export type AdventureCharacters = z.infer<typeof adventureCharactersSchema>
export type AdventureCharacter = AdventureCharacters['characters'][number]

const publicCharacterSchema = storedCharacterSchema.pick({
  serverId: true,
  characterId: true,
  characterName: true,
  level: true,
  jobId: true,
  jobGrowId: true,
  jobName: true,
  jobGrowName: true,
  fame: true,
  role: true,
  score: true
})

export const publicAdventureSchema = z.object({
  adventureId: z.string(),
  adventureName: z.string(),
  characters: z.array(publicCharacterSchema)
})

export type PublicAdventure = z.infer<typeof publicAdventureSchema>

export const adventureAffiliationSchema = publicAdventureSchema
  .pick({
    adventureId: true,
    adventureName: true
  })
  .extend({
    hasVisibleCharacters: z.boolean()
  })

export type AdventureAffiliation = z.infer<typeof adventureAffiliationSchema>

export const MAX_ADVENTURE_NAME_LENGTH = 40

export function isSearchableAdventureName(name: string): boolean {
  return (
    name.length > 0 && name.length <= MAX_ADVENTURE_NAME_LENGTH && name !== '.' && name !== '..'
  )
}
