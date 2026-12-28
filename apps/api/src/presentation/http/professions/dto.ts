import {
  PROFESSION_ITEM_KEY_PATTERN,
  PROFESSION_RECIPE_KEY_PATTERN
} from '@dfragon/lib/professions'
import { z } from 'zod'

const MAX_PRICE_ITEMS = 200

export const professionPricesInput = z.strictObject({
  itemKeys: z.array(z.string().regex(PROFESSION_ITEM_KEY_PATTERN)).min(1).max(MAX_PRICE_ITEMS)
})

export const recipeViewInput = z.strictObject({
  recipeKey: z.string().regex(PROFESSION_RECIPE_KEY_PATTERN)
})
