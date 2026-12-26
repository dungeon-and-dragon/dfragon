import type { ProfessionRecipeChange, ProfessionRecipeVisibility } from '@dfragon/database'

export interface ProfessionRecipeRepository {
  read(): Promise<ProfessionRecipeVisibility[]>
  save(updates: readonly ProfessionRecipeChange[]): Promise<ProfessionRecipeVisibility[]>
}
