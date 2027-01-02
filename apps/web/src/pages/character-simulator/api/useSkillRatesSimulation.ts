import { z } from 'zod'
import type { CharacterIdentity } from '#entities/character'
import {
  isWornEquipment,
  type SimulationBody
} from '#pages/character-simulator/model/simulator-draft'
import {
  simulationMetaSchema,
  type SimulationMeta,
  type SimulationQueryResult,
  useSimulationQuery
} from '#entities/character-detail'

export const SKILL_RATES_PATH = '/skill-rates'

const skillRateBreakdownSchema = z.object({
  attacks: z.array(
    z.object({
      coefficient: z.number(),
      hits: z.number(),
      repeatSeconds: z.number().positive().optional()
    })
  ),
  multipliers: z.array(
    z.object({
      kind: z.enum(['skill', 'equipment', 'passive']),
      name: z.string(),
      rate: z.number()
    })
  ),
  cooldown: z
    .object({
      baseName: z.string(),
      base: z.number(),
      steps: z.array(z.object({ name: z.string(), change: z.number(), seconds: z.number() })),
      seconds: z.number(),
      divisor: z.number().nullable()
    })
    .nullable()
})

// breakdown은 응답에 계산 내역이 없던 API에서도 표를 받게 optional로 둔다.
const skillRateRowSchema = z.object({
  skillId: z.string(),
  name: z.string(),
  requiredLevel: z.number().int(),
  learnedLevel: z.number().int(),
  level: z.number().int(),
  coefficient: z.number(),
  cooldown: z.number().positive().nullable(),
  perCooldown: z.number().nullable(),
  breakdown: skillRateBreakdownSchema.nullable().optional()
})

const bossDamageRowSchema = z.object({
  skillId: z.string(),
  kind: z.enum(['cast', 'automatic', 'interval']),
  seconds: z.number().nonnegative().nullable(),
  coefficient: z.number().nonnegative(),
  perCooldown: z.number().nonnegative().nullable(),
  damage: z.number().nonnegative()
})

const bossDamageSchema = z.object({
  version: z.literal('1'),
  name: z.string().min(1),
  maxHp: z.number().positive(),
  estimated: z.literal(true),
  incompleteEquipment: z.boolean().optional(),
  rows: z.array(bossDamageRowSchema)
})

export type BossDamage = z.output<typeof bossDamageSchema>
export type BossDamageRow = z.output<typeof bossDamageRowSchema>

const skillRatesSchema = z.object({
  bossDamage: bossDamageSchema.nullable().catch(null).optional(),
  version: z.string(),
  weapon: z.string(),
  rows: z.array(skillRateRowSchema)
})

const jobSkillSchema = z.object({ skillId: z.string(), name: z.string() })

// skills는 응답에 그 목록이 없던 API에서도 표를 받게 optional로 둔다.
export const skillRatesResponseSchema = z.object({
  skillRates: z
    .object({
      baseline: skillRatesSchema.nullable(),
      simulated: skillRatesSchema.nullable(),
      skills: z.array(jobSkillSchema).optional()
    })
    .nullable(),
  meta: simulationMetaSchema.optional()
})

export type SkillRateBreakdown = z.output<typeof skillRateBreakdownSchema>
export type SkillRateRow = z.output<typeof skillRateRowSchema>
export type SkillRates = z.output<typeof skillRatesSchema>
export type JobSkill = z.output<typeof jobSkillSchema>
export type SkillRatesSimulation = NonNullable<
  z.output<typeof skillRatesResponseSchema>['skillRates']
>
export type SkillRatesSimulationResult = SimulationQueryResult<SkillRatesSimulation | null> & {
  readonly meta?: SimulationMeta | undefined
}

/**
 * null이면 퍼쿨 표가 없는 전직이다. baseline이 null이면 착용 무기가 없어 지금 표가 없고, simulated가 null이면 바꾼 장비로 계산하지
 * 못했다.
 */
export function useSkillRatesSimulation(
  identity: CharacterIdentity,
  body: SimulationBody,
  enabled: boolean
): SkillRatesSimulationResult {
  const result = useSimulationQuery(identity, body, SKILL_RATES_PATH, skillRatesResponseSchema, {
    enabled,
    reset: isWornEquipment(body)
      ? ({ skillRates }) => ({
          skillRates: skillRates && { ...skillRates, simulated: skillRates.baseline }
        })
      : undefined
  })

  if (result.status !== 'success') {
    return result
  }

  const { skillRates, meta } = result.data

  return { ...result, data: skillRates, meta }
}
