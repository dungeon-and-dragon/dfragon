import type { FetchAuctionMarketPrices } from '@dfragon/server-core/application/auction-prices/ports.js'
import type { GoldExchangeRate } from '@dfragon/database'
import type { PackageQuote } from '@dfragon/lib/package-analysis'

export interface PackagePriceDependencies {
  readQuotes?: (slug: string, revision: string) => Promise<PackageQuote[]>
  readGoldRate?: (slug: string, startsAt: Date, endsAt: Date) => Promise<GoldExchangeRate | null>
  fetchManifest: () => Promise<unknown>
  fetchPrices: FetchAuctionMarketPrices
  isMaintenance?: () => boolean
  now?: () => number
}
