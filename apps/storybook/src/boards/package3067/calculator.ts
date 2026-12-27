import {
  analyzePackage,
  type PackageAction,
  type PackageDefinition,
  type MarketSnapshot,
  type PurchaseAnalysis
} from '@dfragon/lib/package-analysis'

const boxIds = ['avatar', 'title', 'creature', 'aura', 'sera'] as const
export const priceIds = ['bundle', ...boxIds, 'card'] as const
export type PriceId = (typeof priceIds)[number]
export type Prices = Record<PriceId, number>
export const routeOptions = [
  { value: 'whole', label: '통판매' },
  { value: 'split', label: '상자 분리 판매' },
  { value: 'exchange', label: '코인 교환' },
  { value: 'keep', label: '카드 10장 보유' }
] as const

export type Route = (typeof routeOptions)[number]['value']

export const lowest: Prices = {
  bundle: 30_500_000,
  avatar: 12_500_000,
  title: 8_200_000,
  creature: 6_300_000,
  aura: 4_100_000,
  sera: 2_100_000,
  card: 3_850_000
}

export const sold: Prices = {
  bundle: 30_000_000,
  avatar: 12_000_000,
  title: 8_000_000,
  creature: 6_000_000,
  aura: 4_000_000,
  sera: 2_000_000,
  card: 3_800_000
}

export const latest: Prices = {
  ...lowest,
  avatar: 12_100_000,
  aura: 4_000_000,
  card: 3_900_000
}

export type ChargeTier = {
  id: number
  discount: number
  limit: number
}

export type Calculator = {
  tiers: ChargeTier[]
  rate: number
  fee: number
  route: Route
  prices: Prices
  benefits: Partial<Record<Route, Record<number, number>>>
  rewards: Record<'finalTitle' | 'finalCreature', { gold: number; owned: boolean }>
}

export const defaults: Calculator = {
  tiers: [{ id: 1, discount: 7, limit: 150_000 }],
  rate: 720,
  fee: 5,
  route: 'exchange',
  prices: lowest,
  benefits: {},
  rewards: {
    finalTitle: { gold: 14_500_000, owned: false },
    finalCreature: { gold: 8_500_000, owned: false }
  }
}

const contents = boxIds.map((itemId) => ({ itemId, quantity: 1 }))
export const premiumCoins = [1, 2, 2, 2, 2, 2, 3, 3, 3]
const premiums = premiumCoins.map((quantity, index) => {
  const purchase = index + 2

  return { purchase, items: [{ itemId: 'premium', quantity }] }
})

export const boxCoins = { avatar: 4, title: 3, creature: 4, aura: 3, sera: 2 }
const boxTrades = Object.fromEntries(
  boxIds.map((itemId) => {
    const cost = { itemId, quantity: 1 }
    const reward = { itemId: 'coin', quantity: boxCoins[itemId] }

    return [itemId, { cost, reward }]
  })
)

const definition: PackageDefinition = {
  packageId: 'bundle',
  priceSera: 39_200,
  items: {
    bundle: { kind: 'tradable', marketId: 'bundle', contents },
    avatar: { kind: 'tradable', marketId: 'avatar' },
    title: { kind: 'tradable', marketId: 'title' },
    creature: { kind: 'tradable', marketId: 'creature' },
    aura: { kind: 'tradable', marketId: 'aura' },
    sera: { kind: 'tradable', marketId: 'sera' },
    card: { kind: 'tradable', marketId: 'card' },
    coin: { kind: 'material' },
    premium: { kind: 'material' },
    finalTitle: { kind: 'boundReward', equivalentMarketId: 'finalTitle' },
    finalCreature: { kind: 'boundReward', equivalentMarketId: 'finalCreature' }
  },
  rewards: [
    ...premiums,
    { purchase: 9, items: [{ itemId: 'finalTitle', quantity: 1 }] },
    { purchase: 10, items: [{ itemId: 'finalCreature', quantity: 1 }] }
  ],
  exchanges: {
    ...boxTrades,
    card: { cost: { itemId: 'coin', quantity: 2 }, reward: { itemId: 'card', quantity: 1 } },
    bonus: {
      cost: { itemId: 'premium', quantity: 2 },
      reward: { itemId: 'card', quantity: 1 },
      limit: 50
    }
  }
}

const open: PackageAction = { kind: 'open', itemId: 'bundle', quantity: 1 }
const sellBoxes = boxIds.map<PackageAction>((itemId) => ({ kind: 'sell', itemId, quantity: 1 }))
const tradeBoxes = boxIds.map<PackageAction>((exchangeId) => ({
  kind: 'exchange',
  exchangeId,
  quantity: 1
}))
const exchange: PackageAction[] = [
  open,
  ...tradeBoxes,
  { kind: 'exchange', exchangeId: 'card', quantity: 'all' },
  { kind: 'exchange', exchangeId: 'bonus', quantity: 'all' }
]
const actions: Record<Route, PackageAction[]> = {
  whole: [{ kind: 'sell', itemId: 'bundle', quantity: 1 }],
  split: [open, ...sellBoxes],
  exchange: [...exchange, { kind: 'sell', itemId: 'card', quantity: 'all' }],
  keep: [...exchange, { kind: 'sell', itemId: 'card', quantity: 8 }]
}

export function routeForPrice(id: PriceId, current: Route): Route {
  if (id === 'bundle') {
    return 'whole'
  }

  if (id === 'card') {
    if (current === 'keep') {
      return 'keep'
    }

    return 'exchange'
  }

  return 'split'
}

function requiredAmount(value: number | null) {
  if (value === null) {
    throw new Error('시안 가격 누락')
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
    const calculated = definition.priceSera - requiredAmount(listing.listPrice.additionalBurdenWon)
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

function marketSnapshot(
  amounts: Prices,
  rewards: Calculator['rewards'],
  partial: boolean
): MarketSnapshot {
  const prices: Record<string, MarketSnapshot['prices'][string]> = {}
  for (const id of priceIds) {
    const lowestListingGold = partial && id === 'aura' ? null : amounts[id]
    prices[id] = { lowestListingGold, recentSaleGold: sold[id] }
  }

  for (const [id, { gold }] of Object.entries(rewards)) {
    prices[id] = { lowestListingGold: null, recentSaleGold: gold }
  }

  return { fetchedAt: '2026-12-27T15:00:00+09:00', prices }
}

export function calculate(input: Calculator, partial: boolean) {
  const ownedRewardIds = Object.entries(input.rewards)
    .filter(([, reward]) => reward.owned)
    .map(([id]) => id)

  const scenarios = routeOptions.map(({ value }) => ({
    id: value,
    actions: actions[value],
    ownedRewardIds
  }))

  const market = marketSnapshot(input.prices, input.rewards, false)
  const updated = marketSnapshot(latest, input.rewards, partial)
  const auctionFeeBps = Math.round(input.fee * 100)
  const options = { discountBps: 0, auctionFeeBps, wonPerMillionGold: input.rate, scenarios }
  const result = analyzePackage(definition, market, options)
  const live = analyzePackage(definition, updated, options)

  const tiers = input.tiers.toSorted((a, b) => b.discount - a.discount)
  const charges = result.scenarios[0].rounds.map(({ totalSera }) =>
    allocateCharge(totalSera, tiers)
  )

  const payments = charges.map((charge) => charge.payment)
  const charge = charges[charges.length - 1]
  const { payment } = charge

  const routes = routeOptions.map(({ value, label }, index) => {
    const purchases = result.scenarios[index].rounds
    const last = purchases[purchases.length - 1]
    const edits = input.benefits[value] ?? {}
    const rounds = roundCosts(purchases, edits, payments)
    const cost = rounds[rounds.length - 1].cumulative
    const netGold = requiredAmount(last.listing.netGold)
    const current = latestCost(live.scenarios[index].rounds, edits, payments)
    const baseCost = requiredAmount(last.listing.listPrice.burdenWon)
    const rate = saleRecoveryBps(netGold, input.rate, payment)
    const replacement = requiredAmount(last.replacementNeededGold)
    const equivalentWon = requiredAmount(last.listing.listPrice.savingsNeededWon) + baseCost
    const savings = equivalentWon - cost

    return {
      value,
      label,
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
