import { analyzeAmounts, BASIS_POINTS, difference } from './amounts.js'
import { inventoryByPurchase, lookup, requireSafeInteger } from './inventory.js'
import type {
  AnalysisOptions,
  AnalysisSnapshot,
  CostMetrics,
  MarketSnapshot,
  PackageDefinition,
  PurchaseAnalysis,
  SaleMetrics
} from './types.js'

export type * from './types.js'

// ES2022 타입만 쓰는 lib에서도 웹과 Node가 함께 제공하는 API를 사용한다.
declare function structuredClone<T>(value: T): T

const DEFAULT_PURCHASES = 10

export function analyzePackage(
  definition: PackageDefinition,
  market: MarketSnapshot,
  options: AnalysisOptions
): AnalysisSnapshot {
  const purchases = requireSafeInteger(options.purchases ?? DEFAULT_PURCHASES, 1)
  requireSafeInteger(definition.priceSera, 1)
  requireSafeInteger(options.wonPerMillionGold, 1)

  if (
    requireSafeInteger(options.discountBps) > BASIS_POINTS ||
    requireSafeInteger(options.auctionFeeBps) > BASIS_POINTS
  ) {
    throw new RangeError('할인율과 수수료율은 100% 이하여야 합니다.')
  }

  const scenarios = options.scenarios.map((scenario) => {
    const owned = new Set(scenario.ownedRewardIds)

    for (const id of owned) {
      if (lookup(definition.items, id).kind !== 'boundReward') {
        throw new RangeError('보유 항목에는 귀속 보상만 지정할 수 있습니다.')
      }
    }

    const rounds: PurchaseAnalysis[] = []

    for (const stock of inventoryByPurchase(definition, scenario, purchases)) {
      const amounts = analyzeAmounts(definition, market, options, owned, stock, rounds.at(-1))
      rounds.push({ ...stock, ...amounts })
    }

    return { id: scenario.id, rounds }
  })

  const inputs = structuredClone({ definition, market, options })

  return { ...inputs, scenarios }
}

function costChanges(current: CostMetrics, published: CostMetrics) {
  const wonPerMillionGold = difference(current.wonPerMillionGold, published.wonPerMillionGold)
  const recoveryBps = difference(current.recoveryBps, published.recoveryBps)
  const burdenWon = difference(current.burdenWon, published.burdenWon)
  const additionalBurdenWon = difference(current.additionalBurdenWon, published.additionalBurdenWon)
  const savingsAllWon = difference(current.savingsAllWon, published.savingsAllWon)
  const savingsNeededWon = difference(current.savingsNeededWon, published.savingsNeededWon)

  return {
    wonPerMillionGold,
    recoveryBps,
    burdenWon,
    additionalBurdenWon,
    savingsAllWon,
    savingsNeededWon
  }
}

function saleChanges(current: SaleMetrics, published: SaleMetrics) {
  const netGold = difference(current.netGold, published.netGold)
  const goldPerTenThousandSera = difference(
    current.goldPerTenThousandSera,
    published.goldPerTenThousandSera
  )
  const listPrice = costChanges(current.listPrice, published.listPrice)
  const discounted = costChanges(current.discounted, published.discounted)

  return {
    netGold,
    goldPerTenThousandSera,
    listPrice,
    discounted
  }
}

export function comparePackageMarkets(published: AnalysisSnapshot, currentMarket: MarketSnapshot) {
  const current = analyzePackage(published.definition, currentMarket, published.options)
  const changes = current.scenarios.map(({ id, rounds }, scenarioIndex) => {
    const original = published.scenarios[scenarioIndex]
    const deltas = rounds.map((round, index) => {
      const prior = original.rounds[index]
      const purchase = round.purchase
      const replacementAllGold = difference(round.replacementAllGold, prior.replacementAllGold)
      const replacementNeededGold = difference(
        round.replacementNeededGold,
        prior.replacementNeededGold
      )

      const listing = saleChanges(round.listing, prior.listing)
      const recentSale = saleChanges(round.recentSale, prior.recentSale)

      return {
        purchase,
        replacementAllGold,
        replacementNeededGold,
        listing,
        recentSale
      }
    })

    return { id, rounds: deltas }
  })

  return { current, changes }
}

export { FOREST_BAND, PACKAGE_MARKET } from './forest-band.js'
export {
  AWAKENING,
  PACKAGE_INTERVAL_MS,
  type PackageQuote,
  type PackageQuoteHistoryEntry
} from './awakening.js'
