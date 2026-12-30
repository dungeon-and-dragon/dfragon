import type { NeopleClient } from '@dfragon/neople'
import type { FetchLastAuctionSale } from '#application/lab-items/ports.js'

export function createNeopleLastAuctionSale(
  neople: Pick<NeopleClient, 'auctionSold'>
): FetchLastAuctionSale {
  return async (itemId) => {
    const { rows } = await neople.auctionSold({ itemId, limit: 1 })
    const latest = rows[0]

    if (latest === undefined) {
      return null
    }

    return { unitPrice: latest.unitPrice, soldAt: latest.soldDate }
  }
}
