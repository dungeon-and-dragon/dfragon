import type { RecipeCost } from '#entities/profession'
import { gold } from './gold'

export function recipeComparison({ salePrice, totalOutput, craftCost }: RecipeCost) {
  const purchaseCost = salePrice !== null ? salePrice * totalOutput : null
  const difference =
    purchaseCost !== null && craftCost !== null
      ? Math.round(purchaseCost) - Math.round(craftCost)
      : null

  if (difference === null || difference === 0) {
    const label = difference === null ? '시세 확인 필요' : '동일 가격'

    return { purchaseCost, label, amount: null, method: null }
  }

  const label = difference > 0 ? '직접 만들면' : '구매하면'
  const method: 'craft' | 'buy' = difference > 0 ? 'craft' : 'buy'
  const amount = gold(Math.abs(difference))

  return { purchaseCost, label, amount, method }
}
