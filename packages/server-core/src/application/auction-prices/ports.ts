export interface AuctionListing {
  itemId: string
  itemRarity: string | null
  unitPrice: number
}

export type FetchLowestListing = (
  itemName: string,
  itemId?: string
) => Promise<AuctionListing | null>

export type FetchLowestLevelListing = (
  itemName: string,
  itemTypeDetails: readonly string[]
) => Promise<AuctionListing | null>

export interface FoundItem {
  itemId: string
  itemRarity: string
}

export type FindItem = (itemName: string) => Promise<FoundItem | null>

type AuctionPriceFailure = { status: 'invalid_response' | 'temporary_failure' }

export type ListingPrice =
  | { status: 'ok'; unitPrice: number }
  | { status: 'no_listing' }
  | AuctionPriceFailure

export type RecentSalePrice =
  | { status: 'ok'; medianUnitPrice: number; sampleCount: number; lastSoldAt: Date }
  | { status: 'no_sales' }
  | AuctionPriceFailure

export interface AuctionMarketPrices {
  listing: ListingPrice
  sales: RecentSalePrice
}

export type FetchAuctionMarketPrices = (itemId: string) => Promise<AuctionMarketPrices>
