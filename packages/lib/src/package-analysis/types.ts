export interface ItemQuantity {
  readonly itemId: string
  readonly quantity: number
}

export type PackageItem = {
  readonly contents?: readonly ItemQuantity[]
} & (
  | { readonly kind: 'tradable'; readonly marketId: string }
  | { readonly kind: 'boundReward'; readonly equivalentMarketId: string | null }
  | { readonly kind: 'material' }
)

export interface PackageDefinition {
  readonly packageId: string
  readonly priceSera: number
  readonly items: Readonly<Record<string, PackageItem>>
  readonly rewards: readonly {
    readonly purchase: number
    readonly repeatFromHere?: boolean
    readonly items: readonly ItemQuantity[]
  }[]
  readonly exchanges: Readonly<
    Record<
      string,
      {
        readonly cost: ItemQuantity
        readonly reward: ItemQuantity
        readonly limit?: number
      }
    >
  >
}

export interface MarketSnapshot {
  readonly fetchedAt: string
  readonly prices: Readonly<
    Record<
      string,
      {
        readonly lowestListingGold: number | null
        readonly recentSaleGold: number | null
      }
    >
  >
}

export type PackageAction = {
  // 회차를 지정하지 않으면 구매할 때마다 실행한다. 남은 수량은 다음 회차로 넘긴다.
  readonly purchase?: number
  readonly quantity: number | 'all'
} & (
  | { readonly kind: 'open' | 'sell'; readonly itemId: string }
  | { readonly kind: 'exchange'; readonly exchangeId: string }
)

export interface PackageScenario {
  readonly id: string
  readonly actions: readonly PackageAction[]
  readonly ownedRewardIds?: readonly string[]
}

export interface AnalysisOptions {
  readonly discountBps: number
  readonly auctionFeeBps: number
  readonly wonPerMillionGold: number
  readonly scenarios: readonly PackageScenario[]
  readonly purchases?: number
}

export interface CostMetrics {
  readonly paymentWon: number
  readonly wonPerMillionGold: number | null
  readonly recoveryBps: number | null
  readonly burdenWon: number | null
  readonly additionalBurdenWon: number | null
  readonly savingsAllWon: number | null
  readonly savingsNeededWon: number | null
}

export interface SaleMetrics {
  readonly netGold: number | null
  readonly goldPerTenThousandSera: number | null
  readonly listPrice: CostMetrics
  readonly discounted: CostMetrics
}

export interface PurchaseAnalysis {
  readonly purchase: number
  readonly totalSera: number
  readonly held: readonly ItemQuantity[]
  readonly sold: readonly ItemQuantity[]
  readonly replacementAllGold: number | null
  readonly replacementNeededGold: number | null
  readonly listing: SaleMetrics
  readonly recentSale: SaleMetrics
}

export interface AnalysisSnapshot {
  readonly definition: PackageDefinition
  readonly market: MarketSnapshot
  readonly options: AnalysisOptions
  readonly scenarios: readonly {
    readonly id: string
    readonly rounds: readonly PurchaseAnalysis[]
  }[]
}
