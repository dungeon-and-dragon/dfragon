import {
  type DatabaseClient,
  type ProfessionRecipeChange,
  type ProfessionRecipeVisibility,
  readProfessionRecipeVisibility,
  setProfessionRecipeVisibility
} from '@dfragon/database'
import type { ProfessionRecipeRepository } from '#application/profession-recipes/repository.js'

export class DatabaseProfessionRecipeRepository implements ProfessionRecipeRepository {
  readonly #client: DatabaseClient

  constructor(client: DatabaseClient) {
    this.#client = client
  }

  read(): Promise<ProfessionRecipeVisibility[]> {
    return readProfessionRecipeVisibility(this.#client)
  }

  save(updates: readonly ProfessionRecipeChange[]): Promise<ProfessionRecipeVisibility[]> {
    return setProfessionRecipeVisibility(this.#client, updates)
  }
}
