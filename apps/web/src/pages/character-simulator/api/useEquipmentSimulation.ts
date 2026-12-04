import { z } from 'zod'
import { apiCardScoreSchema, type CharacterIdentity } from '#entities/character'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'
import { useSimulationQuery } from './simulation-query'

const simulationSchema = z.object({
  baseline: apiCardScoreSchema.nullable(),
  simulated: apiCardScoreSchema.nullable()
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
