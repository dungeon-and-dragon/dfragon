import type { FetchAuctionMarketPrices } from '@dfragon/server-core/application/auction-prices/ports.js'

export interface PackagePriceDependencies {
  fetchManifest: () => Promise<unknown>
  fetchPrices: FetchAuctionMarketPrices
  isMaintenance?: () => boolean
  now?: () => number
}
