import { lookup, requireSafeInteger } from './inventory.js'
import type {
  AnalysisOptions,
  CostMetrics,
  ItemQuantity,
  MarketSnapshot,
  PackageDefinition,
  SaleMetrics
} from './types.js'

export const BASIS_POINTS = 10_000
const MILLION = 1_000_000
const SERA_RATE_UNIT = 10_000n

type PriceBasis = keyof MarketSnapshot['prices'][string]

function divide(numerator: bigint, denominator: bigint, roundDown = false) {
  const adjustment = roundDown ? 0n : denominator / 2n
  const quotient = Number((numerator + adjustment) / denominator)

  return requireSafeInteger(quotient)
}

export function difference(current: number | null, previous: number | null) {
  if (current === null || previous === null) {
    return null
  }

  return requireSafeInteger(current - previous, Number.MIN_SAFE_INTEGER)
}

export function analyzeAmounts(
  definition: PackageDefinition,
  market: MarketSnapshot,
  options: AnalysisOptions,
  owned: ReadonlySet<string>,
  { purchase, held, sold }: { purchase: number; held: ItemQuantity[]; sold: ItemQuantity[] },
  previous?: { listing: SaleMetrics; recentSale: SaleMetrics }
) {
  const totalSera = requireSafeInteger(purchase * definition.priceSera, 1)
  const { wonPerMillionGold: rate, discountBps, auctionFeeBps } = options

  function price(id: string, basis: PriceBasis) {
    if (!Object.hasOwn(market.prices, id)) {
      return null
    }

    const value = market.prices[id][basis]

    if (value == null) {
      return null
    }

    // 짝수 표본의 거래 단가 중앙값은 0.5골드 단위일 수 있다.
    if (basis === 'recentSaleGold' && value >= 0 && value % 1 === 0.5) {
      return requireSafeInteger(Math.round(value))
    }

    return requireSafeInteger(value)
  }

  function replacementGold(excludeOwned: boolean) {
    let total = 0

    for (const { itemId, quantity } of held) {
      const item = lookup(definition.items, itemId)

      if (item.kind !== 'boundReward' || (excludeOwned && owned.has(itemId))) {
        continue
      }

      const id = item.equivalentMarketId
      const gold = id !== null ? price(id, 'recentSaleGold') : null

      if (gold === null) {
        return null
      }

      total = requireSafeInteger(total + gold * quantity)
    }

    return total
  }

  function netProceeds(basis: PriceBasis) {
    let gross = 0n

    for (const { itemId, quantity } of sold) {
      const item = lookup(definition.items, itemId)

      if (item.kind !== 'tradable') {
        throw new RangeError('판매할 수 없는 아이템입니다.')
      }

      const gold = price(item.marketId, basis)

      if (gold === null) {
        return null
      }

      gross += BigInt(gold) * BigInt(quantity)
    }

    return divide(gross * BigInt(BASIS_POINTS - auctionFeeBps), BigInt(BASIS_POINTS), true)
  }

  function toWon(gold: number | null) {
    if (gold === null) {
      return null
    }

    return divide(BigInt(gold) * BigInt(rate), BigInt(MILLION))
  }

  const replacementAllGold = replacementGold(false)
  const replacementNeededGold = replacementGold(true)
  const discountedWon = divide(
    BigInt(totalSera) * BigInt(BASIS_POINTS - discountBps),
    BigInt(BASIS_POINTS)
  )

  function sales(netGold: number | null, prior?: SaleMetrics): SaleMetrics {
    function costs(paymentWon: number, last?: CostMetrics): CostMetrics {
      const burdenWon = difference(paymentWon, toWon(netGold))
      const previousBurden = last !== undefined ? last.burdenWon : 0
      const wonPerMillionGold =
        netGold !== null && netGold > 0
          ? divide(BigInt(paymentWon) * BigInt(MILLION), BigInt(netGold))
          : null
      const recoveryBps =
        netGold !== null && paymentWon > 0
          ? divide(
              BigInt(netGold) * BigInt(rate) * BigInt(BASIS_POINTS),
              BigInt(MILLION) * BigInt(paymentWon)
            )
          : null
      const additionalBurdenWon = difference(burdenWon, previousBurden)
      const savingsAllWon = difference(toWon(replacementAllGold), burdenWon)
      const savingsNeededWon = difference(toWon(replacementNeededGold), burdenWon)

      return {
        paymentWon,
        wonPerMillionGold,
        recoveryBps,
        burdenWon,
        additionalBurdenWon,
        savingsAllWon,
        savingsNeededWon
      }
    }

    const goldPerTenThousandSera =
      netGold !== null ? divide(BigInt(netGold) * SERA_RATE_UNIT, BigInt(totalSera)) : null
    const listPrice = costs(totalSera, prior?.listPrice)
    const discounted = costs(discountedWon, prior?.discounted)

    return {
      netGold,
      goldPerTenThousandSera,
      listPrice,
      discounted
    }
  }

  const listing = sales(netProceeds('lowestListingGold'), previous?.listing)
  const recentSale = sales(netProceeds('recentSaleGold'), previous?.recentSale)

  return {
    totalSera,
    replacementAllGold,
    replacementNeededGold,
    listing,
    recentSale
  }
}
