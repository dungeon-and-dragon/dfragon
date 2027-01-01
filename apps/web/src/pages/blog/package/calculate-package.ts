import {
  analyzePackage,
  type MarketSnapshot,
  type PurchaseAnalysis
} from '@dfragon/lib/package-analysis'
import { type NaverOptions, planNaverCharge } from './naver-charge'
import type {
  ChargeTierSpec,
  ComputedPackage,
  ComputedRound,
  ComputedRoute,
  PackageBlogSpec
} from './package-types'

const BASIS_POINTS = 10_000

function allocateCharge(amount: number, tiers: readonly ChargeTierSpec[]) {
  const rows = tiers.map((tier) => ({ ...tier, applied: 0, saved: 0 }))
  let remainder = amount
  let discounted = 0

  for (const row of rows.toSorted((a, b) => b.discount - a.discount)) {
    const applied = row.discount > 0 ? Math.min(remainder, row.limit ?? remainder) : 0
    const discountBps = Math.round(row.discount * 100)
    const paid = Math.round((applied * (BASIS_POINTS - discountBps)) / BASIS_POINTS)
    row.applied = applied
    row.saved = applied - paid
    remainder -= applied
    discounted += paid
  }

  return { payment: discounted + remainder, standard: { rows, remainder } }
}

function calculateCharge(amount: number, tiers: readonly ChargeTierSpec[], options?: NaverOptions) {
  if (!options) {
    return allocateCharge(amount, tiers)
  }

  const naver = planNaverCharge(amount, options)

  return { naver, payment: naver.methods[options.method].payment }
}

function saleRecoveryBps(netGold: number, wonPerMillion: number, payment: number) {
  if (payment === 0) {
    return null
  }

  return Math.round((netGold * wonPerMillion) / (payment * 100))
}

function buildMarketSnapshot(spec: PackageBlogSpec): MarketSnapshot | null {
  if (!spec.definition || !spec.fetchedAt) {
    return null
  }

  const prices: Record<string, MarketSnapshot['prices'][string]> = {}

  for (const entry of spec.market) {
    prices[entry.marketId] = {
      lowestListingGold: entry.lowest,
      recentSaleGold: entry.sold
    }
  }

  for (const reward of spec.rewards) {
    const item = spec.definition.items[reward.id]

    if (item?.kind === 'boundReward' && item.equivalentMarketId !== null) {
      prices[item.equivalentMarketId] = {
        lowestListingGold: null,
        recentSaleGold: reward.gold
      }
    }
  }

  return { fetchedAt: spec.fetchedAt, prices }
}

function computeRoundsFromAnalysis(
  spec: PackageBlogSpec,
  analysisRounds: readonly PurchaseAnalysis[],
  payments: readonly number[]
): readonly ComputedRound[] {
  let cumulative = 0

  return spec.rounds.map((roundSpec, index) => {
    const analyzed = analysisRounds[index]
    const paidTotal = payments[index]
    const payment = paidTotal - (payments[index - 1] ?? 0)
    const additionalBurden = analyzed?.listing.listPrice.additionalBurdenWon ?? null

    if (additionalBurden === null || analyzed === undefined) {
      return {
        ...roundSpec,
        payment,
        paidTotal,
        recoveredWon: null,
        additionalCost: null,
        cumulativeCost: null
      }
    }

    const recoveredWon = spec.priceSera - additionalBurden
    const additionalCost = payment - recoveredWon
    cumulative += additionalCost

    return {
      ...roundSpec,
      payment,
      paidTotal,
      recoveredWon,
      additionalCost,
      cumulativeCost: cumulative
    }
  })
}

export function computePackage(
  spec: PackageBlogSpec,
  ownedRewardIds: ReadonlySet<string>,
  naverOptions?: NaverOptions,
  tiers: readonly ChargeTierSpec[] = spec.tiers
): ComputedPackage {
  const charges = Array.from({ length: spec.purchaseCount }, (_, index) =>
    calculateCharge((index + 1) * spec.priceSera, tiers, naverOptions)
  )
  const payments = charges.map((entry) => entry.payment)
  const finalCharge = charges[charges.length - 1]
  const listPrice = spec.purchaseCount * spec.priceSera
  const saved = listPrice - finalCharge.payment
  const effectiveDiscount = listPrice > 0 ? Math.round((saved * BASIS_POINTS) / listPrice) / 100 : 0
  const snapshot = buildMarketSnapshot(spec)

  const analyzedScenarios = new Map<string, readonly PurchaseAnalysis[]>()

  if (spec.definition && snapshot) {
    const scenarios = spec.routes
      .filter((route) => route.actions !== undefined)
      .map((route) => ({
        id: route.value,
        actions: route.actions ?? [],
        ownedRewardIds: [...ownedRewardIds]
      }))

    if (scenarios.length > 0) {
      const result = analyzePackage(spec.definition, snapshot, {
        discountBps: 0,
        auctionFeeBps: Math.round(spec.fee * 100),
        wonPerMillionGold: spec.rate,
        purchases: spec.purchaseCount,
        scenarios
      })

      for (const scenario of result.scenarios) {
        analyzedScenarios.set(scenario.id, scenario.rounds)
      }
    }
  }

  const draftRoutes = spec.routes.map((routeSpec) => {
    const analysisRounds = analyzedScenarios.get(routeSpec.value)

    if (!analysisRounds) {
      const rounds: ComputedRound[] = spec.rounds.map((roundSpec, index) => {
        const paidTotal = payments[index]
        const payment = paidTotal - (payments[index - 1] ?? 0)

        return {
          ...roundSpec,
          payment,
          paidTotal,
          recoveredWon: null,
          additionalCost: null,
          cumulativeCost: null
        }
      })

      return {
        value: routeSpec.value,
        label: routeSpec.label,
        iconLabel: routeSpec.iconLabel,
        composition: routeSpec.composition,
        item: routeSpec.item,
        noteBadge: routeSpec.noteBadge,
        netGold: null,
        recoveryBps: null,
        cost: null,
        listPrice,
        payment: finalCharge.payment,
        isLowestCost: false,
        rounds,
        replacementGold: null,
        equivalentWon: null,
        savingsWon: null
      }
    }

    const rounds = computeRoundsFromAnalysis(spec, analysisRounds, payments)
    const lastAnalyzed = analysisRounds[analysisRounds.length - 1]
    const lastRound = rounds[rounds.length - 1]
    const netGold = lastAnalyzed.listing.netGold
    const cost = lastRound.cumulativeCost
    const recoveryBps =
      netGold !== null ? saleRecoveryBps(netGold, spec.rate, finalCharge.payment) : null
    const replacementGold = lastAnalyzed.replacementNeededGold
    const baseBurden = lastAnalyzed.listing.listPrice.burdenWon
    const baseSavings = lastAnalyzed.listing.listPrice.savingsNeededWon
    const equivalentWon =
      baseBurden !== null && baseSavings !== null ? baseSavings + baseBurden : null
    const savingsWon = equivalentWon !== null && cost !== null ? equivalentWon - cost : null

    return {
      value: routeSpec.value,
      label: routeSpec.label,
      iconLabel: routeSpec.iconLabel,
      composition: routeSpec.composition,
      item: routeSpec.item,
      noteBadge: routeSpec.noteBadge,
      netGold,
      recoveryBps,
      cost,
      listPrice,
      payment: finalCharge.payment,
      isLowestCost: false,
      rounds,
      replacementGold,
      equivalentWon,
      savingsWon
    }
  })

  const pricedCosts = draftRoutes
    .map((route) => route.cost)
    .filter((cost): cost is number => cost !== null)
  const lowestCost = pricedCosts.length > 0 ? Math.min(...pricedCosts) : null

  const routes: ComputedRoute[] = draftRoutes.map((route) => ({
    ...route,
    isLowestCost: lowestCost !== null && route.cost === lowestCost
  }))

  // 시세가 전부 미확인인 경우에도 공통 회차별 결제액과 보상은 표시한다.
  const active = routes.find((route) => route.isLowestCost) ?? routes[0]

  return {
    listPrice,
    ...finalCharge,
    saved,
    effectiveDiscount,
    routes,
    active
  }
}
