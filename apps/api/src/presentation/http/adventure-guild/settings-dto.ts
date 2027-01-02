import { z } from 'zod'
import type { RankedStoredCharacter } from '@dfragon/database'
import { CharacterDetailFailure } from '@dfragon/server-core/domain/character-failure.js'
import type { AdventureWeeklyClears } from '#domain/adventure-guild/index.js'
import { type CharacterRow, toCharacterRow } from '#domain/character-row.js'

const idDecimal = /^[1-9][0-9]{0,18}$/
const maxDatabaseId = 9_223_372_036_854_775_807n
const adventureIdSchema = z
  .string()
  .regex(idDecimal)
  .transform(BigInt)
  .refine((id) => id <= maxDatabaseId)

export const accountInput = z.object({ accountId: z.string().regex(idDecimal) })
export const publicRefreshInput = z.strictObject({})

export const orderInput = accountInput.extend({ adventureIds: z.array(adventureIdSchema).max(10) })

const colors = ['blue', 'green', 'yellow', 'pink', 'purple', 'gray'] as const
export const settingsInput = accountInput
  .extend({
    alias: z.string().trim().min(1).max(40).nullable().optional(),
    color: z.enum(colors).optional(),
    defaultVisible: z.boolean().optional(),
    defaultWeekly: z.boolean().optional()
  })
  .refine(
    ({ alias, color, defaultVisible, defaultWeekly }) =>
      alias !== undefined ||
      color !== undefined ||
      defaultVisible !== undefined ||
      defaultWeekly !== undefined
  )

const characterIdentity = z.object({
  serverId: z.string().min(1).max(20),
  characterId: z.string().min(1).max(80)
})

export const characterOrderInput = accountInput.extend({
  characters: z.array(characterIdentity).min(1)
})

export const charactersInput = accountInput
  .extend({
    targets: z.union([z.literal('all'), z.array(characterIdentity).min(1).max(500)]),
    visibility: z.enum(['public', 'hidden', 'removed']).optional(),
    visible: z.boolean().optional(),
    weekly: z.boolean().optional()
  })
  .refine(
    ({ visibility, visible, weekly }) =>
      visibility !== undefined || visible !== undefined || weekly !== undefined
  )

export function parseAdventureId(raw: string | undefined) {
  const parsed = adventureIdSchema.safeParse(raw)
  if (!parsed.success) {
    throw new CharacterDetailFailure('query')
  }

  return parsed.data
}

export function toPublicCharacter(character: RankedStoredCharacter) {
  return toPublicCharacterFields(toCharacterRow(character))
}

function toPublicCharacterFields({
  serverId,
  characterId,
  characterName,
  level,
  jobId,
  jobGrowId,
  jobName,
  jobGrowName,
  fame,
  role,
  score
}: CharacterRow) {
  return {
    serverId,
    characterId,
    characterName,
    level,
    jobId,
    jobGrowId,
    jobName,
    jobGrowName,
    fame,
    role,
    score
  }
}

export function toPublicWeeklyResponse({
  adventureId,
  adventureName,
  clearNames,
  characters
}: AdventureWeeklyClears & { adventureId: bigint; adventureName: string }) {
  const rows = characters.map((character) => ({
    ...toPublicCharacterFields(character),
    weeklyClears: character.weeklyClears,
    setupWarnings: character.setupWarnings
  }))

  return { adventureId: adventureId.toString(), adventureName, clearNames, characters: rows }
}
