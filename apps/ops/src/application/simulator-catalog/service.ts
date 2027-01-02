import {
  type SimulatorCatalogItemInput,
  simulatorCatalogSeed
} from '@dfragon/lib/simulator-catalog'
import type { SimulatorCatalogRepository } from './repository.js'

export function createSimulatorCatalogService(repository: SimulatorCatalogRepository) {
  return {
    list: () => repository.list(),
    save: (input: SimulatorCatalogItemInput) => repository.save(input),
    seed: () => repository.seed(simulatorCatalogSeed())
  }
}

export type SimulatorCatalogService = ReturnType<typeof createSimulatorCatalogService>
