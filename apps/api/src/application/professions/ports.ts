import type { AuctionListing } from '@dfragon/server-core/application/auction-prices/ports.js'

export interface ProfessionPriceDependencies {
  showAllRecipesWhenEmpty?: boolean
  fetchCatalog: () => Promise<unknown>
  fetchLowestListing: (name: string, neopleItemId: string) => Promise<AuctionListing | null>
  now?: () => number
}
