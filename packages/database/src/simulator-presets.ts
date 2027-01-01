import type { DatabaseClient } from './client.js'
import type { Prisma } from './generated/prisma/client.js'

export interface SimulatorPresetScope {
  readonly accountId: bigint
  readonly serverId: string
  readonly characterId: string
}

export interface SimulatorPresetSlot extends SimulatorPresetScope {
  readonly slotNo: number
}

export function createDatabaseSimulatorPresetStore(client: DatabaseClient) {
  return {
    list(scope: SimulatorPresetScope) {
      return client.simulatorPreset.findMany({
        where: scope,
        select: { slotNo: true, name: true, changes: true, updatedAt: true },
        orderBy: { slotNo: 'asc' }
      })
    },

    async save(slot: SimulatorPresetSlot, changes: Prisma.InputJsonObject, name?: string | null) {
      const data = name !== undefined ? { changes, name } : { changes }
      await client.simulatorPreset.upsert({
        where: { accountId_serverId_characterId_slotNo: slot },
        create: { ...slot, ...data },
        update: data
      })
    },

    async rename(slot: SimulatorPresetSlot, name: string | null) {
      const { count } = await client.simulatorPreset.updateMany({ where: slot, data: { name } })

      return count === 1
    },

    async delete(slot: SimulatorPresetSlot) {
      const { count } = await client.simulatorPreset.deleteMany({ where: slot })

      return count === 1
    }
  }
}
