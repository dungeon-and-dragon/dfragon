import {
  type SimulatorCatalogItemInput,
  simulatorCatalogItemSchema
} from '@dfragon/lib/simulator-catalog'
import type { DatabaseClient } from './client.js'

export async function listSimulatorCatalogItems(
  client: DatabaseClient
): Promise<SimulatorCatalogItemInput[]> {
  const rows = await client.simulatorCatalogItem.findMany({
    orderBy: { id: 'asc' },
    select: {
      id: true,
      kind: true,
      itemId: true,
      itemName: true,
      itemRarity: true,
      enabled: true,
      status: true,
      scopes: {
        orderBy: { id: 'asc' },
        select: {
          slotColor: true,
          usage: true,
          jobId: true,
          jobGrowId: true,
          role: true,
          mainStat: true
        }
      }
    }
  })

  return rows.map((row) => simulatorCatalogItemSchema.parse(row))
}

export async function saveSimulatorCatalogItem(
  client: DatabaseClient,
  { id, scopes, ...item }: SimulatorCatalogItemInput
): Promise<string | null> {
  return client.$transaction(async (transaction) => {
    const added = await transaction.simulatorCatalogItem.createMany({
      data: [{ id, ...item }],
      skipDuplicates: true
    })
    if (added.count === 0) {
      const updated = await transaction.simulatorCatalogItem.updateMany({
        where: { id, NOT: { kind: 'artifact', itemRarity: '레어' } },
        data: item
      })
      if (updated.count === 0) {
        return null
      }
    }
    await transaction.simulatorCatalogScope.deleteMany({ where: { catalogId: id } })
    await transaction.simulatorCatalogScope.createMany({
      data: scopes.map((scope) => ({ ...scope, catalogId: id }))
    })

    return id
  })
}

export async function seedSimulatorCatalogItems(
  client: DatabaseClient,
  entries: readonly SimulatorCatalogItemInput[]
): Promise<number> {
  const scopesById = new Map(entries.map(({ id, scopes }) => [id, scopes]))

  return client.$transaction(async (transaction) => {
    const added = await transaction.simulatorCatalogItem.createManyAndReturn({
      data: entries.map(({ id, kind, itemId, itemName, itemRarity, enabled, status }) => ({
        id,
        kind,
        itemId,
        itemName,
        itemRarity,
        enabled,
        status
      })),
      skipDuplicates: true,
      select: { id: true }
    })
    await transaction.simulatorCatalogScope.createMany({
      data: added.flatMap(({ id }) =>
        (scopesById.get(id) ?? []).map((scope) => ({ ...scope, catalogId: id }))
      )
    })

    return added.length
  })
}
