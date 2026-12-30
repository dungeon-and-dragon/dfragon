import { forwardCause } from '@dfragon/lib/error-chain'
import { type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import { createNeopleLowestListing as createLowestListing } from '@dfragon/server-core/infrastructure/neople/index.js'
import type { FetchLowestListing } from '#application/amplify-prices/ports.js'
import { AmplifyPriceFailure } from '#domain/amplify-prices/index.js'

export function createNeopleAmplifyListing(neople: NeopleClient): FetchLowestListing {
  const fetchLowestListing = createLowestListing(neople)

  return async (itemName) => {
    try {
      return await fetchLowestListing(itemName)
    } catch (error) {
      if (error instanceof NeopleRequestFailure) {
        throw new AmplifyPriceFailure(error.kind, forwardCause(error))
      }

      throw new AmplifyPriceFailure('api', { cause: error })
    }
  }
}
