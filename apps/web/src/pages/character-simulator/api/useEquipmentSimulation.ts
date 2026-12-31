import type { CharacterIdentity } from '#entities/character'
import {
  EQUIPMENT_SIMULATION_PATH,
  equipmentSimulationSchema,
  useSimulationQuery,
  type EquipmentSimulation
} from '#entities/character-detail'
import {
  isWornEquipment,
  type SimulationBody
} from '#pages/character-simulator/model/simulator-draft'

export type { EquipmentSimulation } from '#entities/character-detail'

export type EquipmentSimulationResult =
  | Readonly<{ status: 'loading' }>
  | Readonly<{ status: 'success'; simulation: EquipmentSimulation; calculating: boolean }>
  | Readonly<{ status: 'error' }>

function wornSimulation({ baseline, fame, solo }: EquipmentSimulation): EquipmentSimulation {
  const wornFame = fame && { baseline: fame.baseline, simulated: fame.baseline }
  const wornSolo = solo && { baseline: solo.baseline, simulated: solo.baseline }

  return { baseline, simulated: baseline, fame: wornFame, solo: wornSolo }
}

export function useEquipmentSimulation(
  identity: CharacterIdentity,
  body: SimulationBody
): EquipmentSimulationResult {
  const result = useSimulationQuery(
    identity,
    body,
    EQUIPMENT_SIMULATION_PATH,
    equipmentSimulationSchema,
    { reset: isWornEquipment(body) ? wornSimulation : undefined }
  )

  if (result.status !== 'success') {
    return result
  }

  return { status: 'success', simulation: result.data, calculating: result.calculating }
}
