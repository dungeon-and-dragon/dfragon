import { z } from 'zod'
import type { CharacterIdentity } from '#entities/character'
import { requestCharacterJson } from '#entities/character-detail'
import { type LoadedResult, useLoadedResult } from '#shared/lib/useLoadedResult'

export const SKILL_RATES_PATH = '/skill-rates'

const skillRateRowSchema = z.object({
  skillId: z.string(),
  name: z.string(),
  requiredLevel: z.number().int(),
  learnedLevel: z.number().int(),
  level: z.number().int(),
  coefficient: z.number(),
  cooldown: z.number().positive().nullable(),
  perCooldown: z.number().nullable()
})

const skillRatesResponseSchema = z.object({
  skillRates: z
    .object({
      version: z.string(),
      weapon: z.string(),
      rows: z.array(skillRateRowSchema)
    })
    .nullable()
})

export type SkillRateRow = z.output<typeof skillRateRowSchema>
export type SkillRates = NonNullable<z.output<typeof skillRatesResponseSchema>['skillRates']>

async function requestSkillRates(identity: CharacterIdentity): Promise<SkillRates | null> {
  const { skillRates } = await requestCharacterJson(
    identity,
    SKILL_RATES_PATH,
    skillRatesResponseSchema
  )

  return skillRates
}

export function useSkillRates(identity: CharacterIdentity): LoadedResult<SkillRates | null> {
  const { serverId, characterId } = identity

  return useLoadedResult(['character', serverId, characterId, 'skill-rates'], () =>
    requestSkillRates(identity)
  )
}
