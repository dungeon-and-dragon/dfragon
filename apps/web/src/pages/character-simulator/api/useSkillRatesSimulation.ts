import { z } from 'zod'
import type { CharacterIdentity } from '#entities/character'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'
import { type SimulationQueryResult, useSimulationQuery } from './simulation-query'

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

const skillRatesSchema = z.object({
  version: z.string(),
  weapon: z.string(),
  rows: z.array(skillRateRowSchema)
})

const skillRatesResponseSchema = z.object({
  skillRates: z
    .object({ baseline: skillRatesSchema.nullable(), simulated: skillRatesSchema.nullable() })
    .nullable()
})

export type SkillRateRow = z.output<typeof skillRateRowSchema>
export type SkillRates = z.output<typeof skillRatesSchema>
export type SkillRatesSimulation = NonNullable<
  z.output<typeof skillRatesResponseSchema>['skillRates']
>

/**
 * null이면 퍼쿨 표가 없는 전직이다. baseline이 null이면 착용 무기가 없어 지금 표가 없고, simulated가 null이면 바꾼 장비로 계산하지
 * 못했다.
 */
export function useSkillRatesSimulation(
  identity: CharacterIdentity,
  body: SimulationBody,
  enabled: boolean
): SimulationQueryResult<SkillRatesSimulation | null> {
  const result = useSimulationQuery(
    identity,
    body,
    SKILL_RATES_PATH,
    skillRatesResponseSchema,
    enabled
  )

  if (result.status !== 'success') {
    return result
  }

  return { ...result, data: result.data.skillRates }
}
