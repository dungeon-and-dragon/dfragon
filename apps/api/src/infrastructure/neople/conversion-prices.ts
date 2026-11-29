import { forwardCause } from '@dfragon/lib/error-chain'
import { type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import { createNeopleLowestListing as createLowestListing } from '@dfragon/server-core/infrastructure/neople/index.js'
import type { FetchLowestListing } from '#application/conversion-prices/ports.js'
import { ConversionPriceFailure } from '#domain/conversion-prices/index.js'

export function createNeopleConversionListing(neople: NeopleClient): FetchLowestListing {
  const fetchLowestListing = createLowestListing(neople)

  return async (itemName) => {
    try {
      return await fetchLowestListing(itemName)
    } catch (error) {
      if (error instanceof NeopleRequestFailure) {
        throw new ConversionPriceFailure(error.kind, forwardCause(error))
      }

      throw new ConversionPriceFailure('api', { cause: error })
    }
  }
}
