import type { AuctionOrb, LabCurrencyIcon, LabItemPriceRow, WornItemId } from '@dfragon/database'

export interface LabItemRepository {
  readAuctionOrbs(): Promise<AuctionOrb[]>
  readLabItemPrices(options?: { includeAuctionItemIds?: boolean }): Promise<LabItemPriceRow[]>
  readCurrencyIcon(id: number): Promise<LabCurrencyIcon | null>
  readItemIcon(itemName: string): Promise<LabCurrencyIcon | null>
  readMostWornItemIds(itemNames: readonly string[]): Promise<WornItemId[]>
}
