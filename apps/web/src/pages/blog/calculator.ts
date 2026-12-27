import {
  analyzePackage,
  type MarketSnapshot,
  type PurchaseAnalysis
} from '@dfragon/lib/package-analysis'
import type { PackageArticle } from '#entities/blog'

export type Prices = Record<string, number>
export type ChargeTier = {
  id: number
  discount: number
  limit: number
}

export type Calculator = {
  tiers: ChargeTier[]
  rate: number
  fee: number
  route: string
  prices: Prices
  benefits: Partial<Record<string, Record<number, number>>>
  rewards: Record<string, { gold: number; owned: boolean }>
}

export function defaultInputs(article: PackageArticle): Calculator {
  const tiers = article.tiers.map((tier, index) => ({ ...tier, id: index + 1 }))
  const { rate, fee, defaultRoute: route } = article
  const prices = Object.fromEntries(
    article.market.map(({ marketId, lowest }) => [marketId, lowest])
  )
  const rewards = Object.fromEntries(
    article.rewards.map(({ id, gold }) => [id, { gold, owned: false }])
  )

  return { tiers, rate, fee, route, prices, benefits: {}, rewards }
}

function requiredAmount(value: number | null) {
  if (value === null) {
    throw new Error('발행 시세 누락')
  }

  return value
}

const BASIS_POINTS = 10_000

function allocateCharge(amount: number, tiers: ChargeTier[]) {
  let remainder = amount
  let discounted = 0
  const allocations = new Map<number, { applied: number; paid: number }>()

  for (const { id, limit, discount } of tiers) {
    const applied = discount > 0 ? Math.min(remainder, limit) : 0
    const discountBps = Math.round(discount * 100)
    const paid = Math.round((applied * (BASIS_POINTS - discountBps)) / BASIS_POINTS)
    allocations.set(id, { applied, paid })
    remainder -= applied
    discounted += paid
  }

  const payment = discounted + remainder
  const saved = amount - payment
  const effectiveDiscount = Math.round((saved * BASIS_POINTS) / amount) / 100

  return { allocations, remainder, payment, saved, effectiveDiscount }
}

function roundCosts(
  rounds: readonly PurchaseAnalysis[],
  edits: Record<number, number>,
  payments: number[]
) {
  let cumulative = 0

  return rounds.map(({ purchase, listing }, index) => {
    const paidTotal = payments[index]
    const payment = paidTotal - (payments[index - 1] ?? 0)
    const calculated = rounds[0].totalSera - requiredAmount(listing.listPrice.additionalBurdenWon)
    const benefit = edits[purchase] ?? calculated
    const cost = payment - benefit
    const edited = edits[purchase] !== undefined
    cumulative += cost

    return { purchase, payment, paidTotal, benefit, cost, cumulative, edited }
  })
}

function latestCost(
  purchases: readonly PurchaseAnalysis[],
  edits: Record<number, number>,
  payments: number[]
) {
  const last = purchases[purchases.length - 1]

  if (last.listing.listPrice.burdenWon === null) {
    return null
  }

  const rounds = roundCosts(purchases, edits, payments)

  return rounds[rounds.length - 1].cumulative
}

function saleRecoveryBps(netGold: number, wonPerMillion: number, payment: number) {
  if (payment === 0) {
    return null
  }

  return Math.round((netGold * wonPerMillion) / (payment * 100))
}

function calculatorSnapshot({ definition, fetchedAt }: PackageArticle, input: Calculator) {
  const items = { ...definition.items }
  const prices: Record<string, MarketSnapshot['prices'][string]> = {}

  for (const [id, lowestListingGold] of Object.entries(input.prices)) {
    prices[id] = { lowestListingGold, recentSaleGold: null }
  }

  // 대체 상품이 없거나 같은 상품을 참조하는 보상도 직접 입력한 가치는 보상마다 다르다.
  for (const [id, { gold }] of Object.entries(input.rewards)) {
    const reward = items[id]

    if (reward.kind !== 'boundReward') {
      throw new Error('귀속 보상이 아닙니다.')
    }

    const equivalentMarketId = 'reward:' + id
    items[id] = { ...reward, equivalentMarketId }
    prices[equivalentMarketId] = { lowestListingGold: null, recentSaleGold: gold }
  }

  return { definition: { ...definition, items }, market: { fetchedAt, prices } }
}

export function calculate(article: PackageArticle, input: Calculator, latest?: MarketSnapshot) {
  const { routes: routeOptions } = article
  const ownedRewardIds = Object.entries(input.rewards)
    .filter(([, reward]) => reward.owned)
    .map(([id]) => id)

  const scenarios = routeOptions.map(({ value, actions }) => ({
    id: value,
    actions,
    ownedRewardIds
  }))

  const { definition, market } = calculatorSnapshot(article, input)
  const auctionFeeBps = Math.round(input.fee * 100)
  const options = { discountBps: 0, auctionFeeBps, wonPerMillionGold: input.rate, scenarios }
  const result = analyzePackage(definition, market, options)
  const live = latest && analyzePackage(definition, latest, options)

  const tiers = input.tiers.toSorted((a, b) => b.discount - a.discount)
  const charges = result.scenarios[0].rounds.map(({ totalSera }) =>
    allocateCharge(totalSera, tiers)
  )

  const payments = charges.map((charge) => charge.payment)
  const charge = charges[charges.length - 1]
  const { payment } = charge

  const routes = routeOptions.map(({ value, label, item }, index) => {
    const purchases = result.scenarios[index].rounds
    const last = purchases[purchases.length - 1]
    const edits = input.benefits[value] ?? {}
    const rounds = roundCosts(purchases, edits, payments)
    const cost = rounds[rounds.length - 1].cumulative
    const netGold = requiredAmount(last.listing.netGold)
    const current = live ? latestCost(live.scenarios[index].rounds, edits, payments) : null
    const baseCost = requiredAmount(last.listing.listPrice.burdenWon)
    const rate = saleRecoveryBps(netGold, input.rate, payment)
    const replacement = requiredAmount(last.replacementNeededGold)
    const equivalentWon = requiredAmount(last.listing.listPrice.savingsNeededWon) + baseCost
    const savings = equivalentWon - cost
    const marketIds = last.sold
      .map(({ itemId }) => definition.items[itemId])
      .flatMap((entry) => (entry.kind === 'tradable' ? [entry.marketId] : []))

    return {
      value,
      label,
      item,
      marketIds,
      rounds,
      cost,
      netGold,
      current,
      payment,
      replacement,
      savings,
      equivalentWon,
      listPrice: last.totalSera,
      rate
    }
  })

  const active = routes.find((route) => route.value === input.route)

  if (!active) {
    throw new Error('판매 경로 누락')
  }

  return { routes, active, charge }
}
