import {
  type AuctionOrbInput,
  type DatabaseClient,
  readAuctionOrbs,
  saveAuctionOrb
} from '@dfragon/database'
import type { AuctionOrbRepository } from '#application/auction-orbs/repository.js'

export class DatabaseAuctionOrbRepository implements AuctionOrbRepository {
  constructor(private readonly client: DatabaseClient) {}

  read() {
    return readAuctionOrbs(this.client)
  }

  save(id: number | null, input: AuctionOrbInput) {
    return saveAuctionOrb(this.client, id, input)
  }
}
