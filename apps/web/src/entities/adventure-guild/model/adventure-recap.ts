import { z } from 'zod'

const count = z.number().int().nonnegative()
const character = z.object({
  serverId: z.string(),
  characterId: z.string(),
  characterName: z.string(),
  fame: count.nullable()
})
const acquisitionTotals = z.object({ primeval: count, epic: count })
const season = z.object({
  id: z.union([z.literal(10), z.literal(11)]),
  complete: z.boolean(),
  backfill: z.object({ done: count, total: count, running: z.boolean() })
})

export const adventureRecapSchema = z.object({
  adventureName: z.string(),
  characterCount: count,
  representativeCharacter: character.nullable(),
  firstPrimevalWeapon: z
    .object({ itemName: z.string(), character, acquiredAt: z.iso.datetime() })
    .nullable(),
  equipment: acquisitionTotals,
  contents: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(['legion', 'raid']),
      total: count,
      hard: count,
      firstClearedAt: z.iso.datetime().nullable(),
      mostPlayedCharacter: character.extend({ count }).nullable()
    })
  ),
  oaths: acquisitionTotals,
  seasons: z
    .array(season)
    .length(2)
    .refine(([first, second]) => first?.id !== second?.id)
})

export type AdventureRecap = z.infer<typeof adventureRecapSchema>
export type RecapSeason = z.infer<typeof season>
