import type { SimulatorCatalogItemInput } from '@dfragon/lib/simulator-catalog'

export interface SimulatorCatalogRepository {
  list(): Promise<SimulatorCatalogItemInput[]>
  save(input: SimulatorCatalogItemInput): Promise<string>
  seed(entries: readonly SimulatorCatalogItemInput[]): Promise<number>
}
