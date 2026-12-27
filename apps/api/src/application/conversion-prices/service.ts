import { blackFangConversionNameList } from '@dfragon/lib/equipment-variants'
import { conversionPriceFailure } from '#domain/conversion-prices/index.js'
import type { AuctionListing, FetchLowestListing } from './ports.js'

// 경매장 최저가는 수시로 바뀌지만 시뮬레이터에서 흑아를 고를 때마다 세트 수만큼 부르지 않게 잠깐 저장한다.
const CACHE_TTL_MS = 5 * 60 * 1000

export interface ConversionPrice {
  itemId: string | null
  itemName: string
  itemRarity: string | null
  unitPrice: number | null
}

export interface ConversionPrices {
  conversions: ConversionPrice[]
}

interface CachedConversionPrices {
  prices: ConversionPrices
  expiresAt: number
}

function conversionPriceOf(itemName: string, listing: AuctionListing | null): ConversionPrice {
  if (listing === null) {
    return { itemId: null, itemName, itemRarity: null, unitPrice: null }
  }

  return {
    itemId: listing.itemId,
    itemName,
    itemRarity: listing.itemRarity,
    unitPrice: listing.unitPrice
  }
}

export class ConversionPriceService {
  private cached: CachedConversionPrices | undefined
  private loading: Promise<ConversionPrices> | undefined

  constructor(
    private readonly fetchLowestListing: FetchLowestListing,
    private readonly now: () => number = Date.now
  ) {}

  async get(): Promise<ConversionPrices> {
    const current = this.cached

    if (current !== undefined && this.now() < current.expiresAt) {
      return current.prices
    }

    this.loading ??= this.load().finally(() => {
      this.loading = undefined
    })

    try {
      return await this.loading
    } catch (error) {
      const failure = conversionPriceFailure(error)

      if (failure.kind === 'unavailable' && current) {
        return current.prices
      }

      throw failure
    }
  }

  private async load(): Promise<ConversionPrices> {
    const startedAt = this.now()
    const names = blackFangConversionNameList()
    const listings = await Promise.all(names.map((name) => this.fetchLowestListing(name)))
    const conversions = names.map((name, index) => conversionPriceOf(name, listings[index] ?? null))
    const prices = { conversions }
    const expiresAt = startedAt + CACHE_TTL_MS
    this.cached = { prices, expiresAt }

    return prices
  }
}
