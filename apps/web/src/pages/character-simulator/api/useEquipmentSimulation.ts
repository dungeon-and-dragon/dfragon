import type { CharacterIdentity } from '#entities/character'
import {
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  type EquipmentSimulation
} from '#entities/character-detail'
import type { SimulationBody } from '#pages/character-simulator/model/simulator-draft'
import { useSimulationQuery } from './simulation-query'

export type { EquipmentSimulation } from '#entities/character-detail'

export type EquipmentSimulationResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; simulation: EquipmentSimulation; calculating: boolean }>
  | Readonly<{ status: 'error' }>

export function useEquipmentSimulation(
  identity: CharacterIdentity,
  body: SimulationBody
): EquipmentSimulationResult {
  const result = useSimulationQuery(
    identity,
    body,
    EQUIPMENT_SIMULATION_PATH,
    equipmentSimulationSchema
  )

  if (result.status !== 'success') {
    return result
  }

  return { status: 'success', simulation: result.data, calculating: result.calculating }
}
