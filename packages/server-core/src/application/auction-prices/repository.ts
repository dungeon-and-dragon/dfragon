import type { AuctionPriceEntry, LabItemPriceTarget } from '@dfragon/database'

export interface AuctionPriceRepository {
  readTargets(): Promise<LabItemPriceTarget[]>
  record(entry: AuctionPriceEntry): Promise<void>
}
