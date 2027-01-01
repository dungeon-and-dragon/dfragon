import type { FetchAuctionMarketPrices } from '@dfragon/server-core/application/auction-prices/ports.js'
import type { PackageQuote } from '@dfragon/lib/package-analysis'

export interface PackagePriceDependencies {
  readQuotes?: (slug: string, revision: string) => Promise<PackageQuote[]>
  fetchManifest: () => Promise<unknown>
  fetchPrices: FetchAuctionMarketPrices
  isMaintenance?: () => boolean
  now?: () => number
}
