import type { SimulatorPresetScope, SimulatorPresetSlot } from '@dfragon/database'
import type { SimulatorPresetChanges } from '#domain/equipment-simulation/index.js'
import type { SimulatorPresetRepository } from './repository.js'

type PresetChange =
  | { kind: 'save'; changes: SimulatorPresetChanges; name?: string | null }
  | { kind: 'rename'; name: string | null }
  | { kind: 'delete' }

export function createSimulatorPresetService(repository: SimulatorPresetRepository) {
  return {
    async list(scope: SimulatorPresetScope) {
      const rows = await repository.list(scope)

      return rows.map(({ slotNo, name, changes, updatedAt }) => ({
        slotNo,
        name,
        changes,
        updatedAt: updatedAt.toISOString()
      }))
    },

    async change(slot: SimulatorPresetSlot, change: PresetChange) {
      switch (change.kind) {
        case 'save':
          await repository.save(slot, change.changes, change.name)

          return true
        case 'rename':
          return repository.rename(slot, change.name)
        case 'delete':
          return repository.delete(slot)
      }
    }
  }
}

export type SimulatorPresetService = ReturnType<typeof createSimulatorPresetService>
