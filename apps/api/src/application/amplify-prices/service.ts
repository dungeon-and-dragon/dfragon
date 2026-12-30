import { AMPLIFY_ITEM_NAMES, amplifyPriceFailure } from '#domain/amplify-prices/index.js'
import type { FetchLowestListing } from './ports.js'

const CACHE_TTL_MS = 5 * 60 * 1000
const STALE_RETRY_MS = 60 * 60 * 1000

export interface AmplifyPrice {
  itemName: string
  itemId: string | null
  itemRarity: string | null
  unitPrice: number | null
}

export interface AmplifyPrices {
  fetchedAt: string
  items: AmplifyPrice[]
}

export class AmplifyPriceService {
  private cached: { prices: AmplifyPrices; expiresAt: number } | undefined
  private loading: Promise<AmplifyPrices> | undefined

  constructor(
    private readonly fetchLowestListing: FetchLowestListing,
    private readonly now: () => number = Date.now
  ) {}

  async get(): Promise<AmplifyPrices> {
    if (this.cached && this.now() < this.cached.expiresAt) {
      return this.cached.prices
    }

    this.loading ??= this.load().finally(() => {
      this.loading = undefined
    })

    return this.loading
  }

  private async load(): Promise<AmplifyPrices> {
    // 한 품목이 먼저 실패해도 나머지 조회가 끝나기 전에 재시도가 겹치지 않게 한다.
    const results = await Promise.allSettled(
      AMPLIFY_ITEM_NAMES.map(async (itemName) => {
        const listing = await this.fetchLowestListing(itemName)

        if (listing === null) {
          return { itemName, itemId: null, itemRarity: null, unitPrice: null }
        }

        const { itemId, itemRarity, unitPrice } = listing

        return { itemName, itemId, itemRarity, unitPrice }
      })
    )
    const items: AmplifyPrice[] = []
    const last = this.cached

    for (const result of results) {
      if (result.status === 'rejected') {
        const failure = amplifyPriceFailure(result.reason)

        if (!last || (failure.kind !== 'unavailable' && failure.kind !== 'timeout')) {
          throw failure
        }

        continue
      }

      items.push(result.value)
    }

    const now = this.now()

    if (last && items.length !== results.length) {
      last.expiresAt = now + STALE_RETRY_MS

      return last.prices
    }

    const prices = { fetchedAt: new Date(now).toISOString(), items }
    this.cached = { prices, expiresAt: now + CACHE_TTL_MS }

    return prices
  }
}
