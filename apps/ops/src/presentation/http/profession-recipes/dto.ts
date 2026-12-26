import type { ProfessionRecipeVisibility } from '@dfragon/database'
import { PROFESSION_RECIPE_KEY_PATTERN } from '@dfragon/lib/professions'
import { z } from 'zod'

const MAX_BATCH_SIZE = 300

export const recipeKeySchema = z.string().regex(PROFESSION_RECIPE_KEY_PATTERN)
export const changeBody = z.strictObject({ shown: z.boolean() })
export const batchBody = z.strictObject({
  updates: z
    .array(changeBody.extend({ recipeKey: recipeKeySchema }))
    .min(1)
    .max(MAX_BATCH_SIZE)
})

export type ProfessionRecipeResponse = { recipeKey: string; shown: boolean; updatedAt: string }

export function toProfessionRecipeResponse({
  recipeKey,
  shown,
  updatedAt
}: ProfessionRecipeVisibility): ProfessionRecipeResponse {
  const timestamp = updatedAt.toISOString()

  return { recipeKey, shown, updatedAt: timestamp }
}
