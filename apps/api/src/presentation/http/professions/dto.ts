import { PROFESSION_ITEM_KEY_PATTERN } from '@dfragon/lib/professions'
import { z } from 'zod'

const MAX_PRICE_ITEMS = 200

export const professionPricesInput = z.strictObject({
  itemKeys: z.array(z.string().regex(PROFESSION_ITEM_KEY_PATTERN)).min(1).max(MAX_PRICE_ITEMS)
})
