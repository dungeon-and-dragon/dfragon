import { queryOptions, skipToken } from '@tanstack/react-query'
import type { EnchantGradeSlot } from '@dfragon/lib/enchant-grades'
import { z } from 'zod'
import { apiCardScoreSchema, type CharacterIdentity } from '#entities/character/@x/character-detail'
import { requestCharacterJson } from './character-api'

export const EQUIPMENT_SIMULATION_PATH = '/simulation'
export const SIMULATION_DELAY_MS = 300

const scorePairSchema = z.object({
  baseline: z.number().nullable(),
  simulated: z.number().nullable()
})

export const equipmentSimulationSchema = z.object({
  baseline: apiCardScoreSchema.nullable(),
  simulated: apiCardScoreSchema.nullable(),
  // 명성을 내기 전 API가 답해도 점수는 그대로 보인다.
  solo: scorePairSchema.optional(),
  fame: scorePairSchema.optional()
})

export type EquipmentSimulation = z.output<typeof equipmentSimulationSchema>

/** `variantId`, `tune`, `potency`, `release`가 null이면 착용 아이템의 값을 그대로 둔다. */
export type EquipmentSimulationChange = Readonly<{
  slotId: EnchantGradeSlot
  reinforce: number
  amplified: boolean
  enchantId: string | null
  variantId: string | null
  tune: number | null
  potency: number | null
  release: number | null
}>

export function characterSimulationQuery<Schema extends z.ZodType>(
  identity: CharacterIdentity | null,
  body: object | null,
  path: string,
  schema: Schema
) {
  return queryOptions({
    queryKey: ['character', identity?.serverId, identity?.characterId, path, body],
    queryFn:
      identity === null || body === null
        ? skipToken
        : () => requestCharacterJson(identity, path, schema, { method: 'post', json: body })
  })
}
