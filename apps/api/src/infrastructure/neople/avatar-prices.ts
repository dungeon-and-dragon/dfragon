import { type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import { z } from 'zod'
import type { AvatarPrice, FetchAvatarPrices } from '#application/avatar-prices/ports.js'

const LISTING_LIMIT = 400
const itemSchema = z.object({ itemId: z.string().min(1) })
const listingSchema = z.object({ count: z.int().positive(), unitPrice: z.int().positive() })

function lowestPrices(rows: readonly unknown[], itemIds: readonly string[]) {
  const prices = new Map<string, AvatarPrice>(itemIds.map((itemId) => [itemId, null]))

  for (const row of rows) {
    const item = itemSchema.safeParse(row)
    if (!item.success) {
      throw new NeopleRequestFailure('api', { invalidResponse: true })
    }

    const { itemId } = item.data
    const current = prices.get(itemId)
    if (current === undefined || current === 'error') {
      continue
    }

    const listing = listingSchema.safeParse(row)
    if (!listing.success) {
      prices.set(itemId, 'error')
      continue
    }

    const { count, unitPrice } = listing.data
    if (count === 1 && (current === null || unitPrice < current)) {
      prices.set(itemId, unitPrice)
    }
  }

  return prices
}

export function createNeopleAvatarPrices(
  neople: Pick<NeopleClient, 'auctionListings'>
): FetchAvatarPrices {
  return async function fetchPrices(itemIds) {
    try {
      const { rows } = await neople.auctionListings(itemIds, LISTING_LIMIT)
      const prices = lowestPrices(rows, itemIds)

      // 응답 행 한도에 찼으면 다른 아이템에 밀린 단품이 있는지 ID별로 확인한다.
      if (rows.length >= LISTING_LIMIT) {
        await Promise.all(
          itemIds.map(async (itemId) => {
            if (prices.get(itemId) !== null) {
              return
            }

            if (itemIds.length === 1) {
              prices.set(itemId, 'error')

              return
            }

            const single = (await fetchPrices([itemId])).get(itemId)
            prices.set(itemId, single !== undefined ? single : 'error')
          })
        )
      }

      return prices
    } catch (error) {
      if (!(error instanceof NeopleRequestFailure)) {
        throw error
      }

      return new Map(itemIds.map((itemId) => [itemId, 'error']))
    }
  }
}
