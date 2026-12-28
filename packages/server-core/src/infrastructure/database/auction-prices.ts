import {
  type AuctionPriceEntry,
  type DatabaseClient,
  readLabItemPriceTargets,
  recordAuctionPrice
} from '@dfragon/database'
import type { AuctionPriceRepository } from '#application/auction-prices/repository.js'

export class DatabaseAuctionPriceRepository implements AuctionPriceRepository {
  constructor(private readonly client: DatabaseClient) {}

  readTargets() {
    return readLabItemPriceTargets(this.client)
  }

  record(entry: AuctionPriceEntry): Promise<void> {
    return recordAuctionPrice(this.client, entry)
  }
}
