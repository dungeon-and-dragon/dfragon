import {
  type DatabaseClient,
  listSimulatorCatalogItems,
  saveSimulatorCatalogItem,
  seedSimulatorCatalogItems
} from '@dfragon/database'
import type { SimulatorCatalogRepository } from '#application/simulator-catalog/repository.js'

export function createDatabaseSimulatorCatalogRepository(
  client: DatabaseClient
): SimulatorCatalogRepository {
  return {
    list: () => listSimulatorCatalogItems(client),
    save: (input) => saveSimulatorCatalogItem(client, input),
    seed: (entries) => seedSimulatorCatalogItems(client, entries)
  }
}
