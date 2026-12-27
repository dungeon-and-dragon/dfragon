import type { AuctionListing } from '@dfragon/server-core/application/auction-prices/ports.js'

export interface ProfessionPriceDependencies {
  showAllRecipesWhenEmpty?: boolean
  isMaintenance?: () => boolean
  fetchCatalog: () => Promise<unknown>
  fetchLowestListing: (name: string, neopleItemId: string) => Promise<AuctionListing | null>
  now?: () => number
}
