import type { AuctionOrb, AuctionOrbInput } from '@dfragon/database'
export interface AuctionOrbRepository {
  read(): Promise<AuctionOrb[]>
  save(id: number | null, input: AuctionOrbInput): Promise<number | null>
}
