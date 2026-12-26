import type { ProfessionRecipeChange, ProfessionRecipeVisibility } from '@dfragon/database'
import { OpsFailure } from '#domain/failure.js'
import type { ProfessionRecipeRepository } from './repository.js'

export class ProfessionRecipeService {
  readonly #repository: ProfessionRecipeRepository

  constructor(repository: ProfessionRecipeRepository) {
    this.#repository = repository
  }

  read(): Promise<ProfessionRecipeVisibility[]> {
    return this.#repository.read()
  }

  save(updates: readonly ProfessionRecipeChange[]): Promise<ProfessionRecipeVisibility[]> {
    const keys = new Set(updates.map(({ recipeKey }) => recipeKey))

    if (keys.size !== updates.length) {
      throw new OpsFailure('request')
    }

    return this.#repository.save(updates)
  }
}
