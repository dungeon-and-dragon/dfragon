import { z } from 'zod'
import { apiCardScoreSchema, type CharacterIdentity } from '#entities/character'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'
import { useSimulationQuery } from './simulation-query'

const scorePairSchema = z.object({
  baseline: z.number().nullable(),
  simulated: z.number().nullable()
})

const simulationSchema = z.object({
  baseline: apiCardScoreSchema.nullable(),
  simulated: apiCardScoreSchema.nullable(),
  // 명성을 내기 전 API가 답해도 점수는 그대로 보인다.
  solo: scorePairSchema.optional(),
  fame: scorePairSchema.optional()
})

export type EquipmentSimulation = z.infer<typeof simulationSchema>

export type EquipmentSimulationResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; simulation: EquipmentSimulation; calculating: boolean }>
  | Readonly<{ status: 'error' }>

export function useEquipmentSimulation(
  identity: CharacterIdentity,
  body: SimulationBody
): EquipmentSimulationResult {
  const result = useSimulationQuery(identity, body, '/simulation', simulationSchema)

  if (result.status !== 'success') {
    return result
  }

  return { status: 'success', simulation: result.data, calculating: result.calculating }
}
