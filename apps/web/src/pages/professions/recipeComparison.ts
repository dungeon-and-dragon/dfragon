import type { RecipeCost } from '#entities/profession'

export function recipeComparison({ salePrice, totalOutput, craftCost }: RecipeCost) {
  const purchaseCost = salePrice !== null ? salePrice * totalOutput : null
  const difference =
    purchaseCost !== null && craftCost !== null
      ? Math.round(purchaseCost) - Math.round(craftCost)
      : null

  if (difference === null || difference === 0) {
    return { purchaseCost, method: null }
  }

  const method: 'craft' | 'buy' = difference > 0 ? 'craft' : 'buy'

  return { purchaseCost, method }
}
