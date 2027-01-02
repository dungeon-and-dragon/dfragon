import {
  isRareArtifact,
  type SimulatorCatalogItemInput,
  simulatorCatalogSeed
} from '@dfragon/lib/simulator-catalog'
import { OpsFailure } from '#domain/failure.js'
import type { SimulatorCatalogRepository } from './repository.js'

export function createSimulatorCatalogService(repository: SimulatorCatalogRepository) {
  return {
    list: async () => (await repository.list()).filter((item) => !isRareArtifact(item)),
    async save(input: SimulatorCatalogItemInput) {
      if (isRareArtifact(input)) {
        throw new OpsFailure('request')
      }
      const id = await repository.save(input)
      if (id === null) {
        throw new OpsFailure('request')
      }

      return id
    },
    seed: () => repository.seed(simulatorCatalogSeed())
  }
}

export type SimulatorCatalogService = ReturnType<typeof createSimulatorCatalogService>
