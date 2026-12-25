import type { DatabaseClient } from './client.js'

export type ProfessionRecipeChange = { recipeKey: string; shown: boolean }
export type ProfessionRecipeVisibility = ProfessionRecipeChange & { updatedAt: Date }

export function readProfessionRecipeVisibility(
  client: DatabaseClient
): Promise<ProfessionRecipeVisibility[]> {
  return client.professionRecipeVisibility.findMany({ orderBy: { recipeKey: 'asc' } })
}

export function setProfessionRecipeVisibility(
  client: DatabaseClient,
  updates: readonly ProfessionRecipeChange[]
): Promise<ProfessionRecipeVisibility[]> {
  const writes = updates.map(({ recipeKey, shown }) =>
    client.professionRecipeVisibility.upsert({
      where: { recipeKey },
      create: { recipeKey, shown },
      update: { shown }
    })
  )

  return client.$transaction(writes)
}
