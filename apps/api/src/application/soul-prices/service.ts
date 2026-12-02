import { SOUL_CRYSTALS, soulPriceFailure } from '#domain/soul-prices/index.js'
import type { AuctionListing, FetchLowestListing } from './ports.js'

// 경매장 최저가는 수시로 바뀌지만 메인 화면을 열 때마다 6번씩 부르지 않게 잠깐 저장한다.
const CACHE_TTL_MS = 5 * 60 * 1000
// 점검, timeout처럼 Neople이 잠시 답하지 않으면 마지막 가격을 주고, 이만큼 뒤에 다시 확인한다.
const STALE_RETRY_MS = 60 * 60 * 1000

export interface SoulPrice {
  itemId: string | null
  itemName: string
  itemRarity: string | null
  unitPrice: number | null
  revelationCount: number
}

export interface SoulPrices {
  crystals: SoulPrice[]
}

interface CachedSoulPrices {
  prices: SoulPrices
  expiresAt: number
}

function soulPriceOf(
  { itemName, revelationCount }: (typeof SOUL_CRYSTALS)[number],
  listing: AuctionListing | null
): SoulPrice {
  if (listing === null) {
    return { itemId: null, itemName, itemRarity: null, unitPrice: null, revelationCount }
  }

  return {
    itemId: listing.itemId,
    itemName,
    itemRarity: listing.itemRarity,
    unitPrice: listing.unitPrice,
    revelationCount
  }
}

export class SoulPriceService {
  private cached: CachedSoulPrices | undefined
  private loading: Promise<SoulPrices> | undefined

  constructor(
    private readonly fetchLowestListing: FetchLowestListing,
    private readonly now: () => number = Date.now
  ) {}

  async get(): Promise<SoulPrices> {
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
      throw soulPriceFailure(error)
    }
  }

  private async load(): Promise<SoulPrices> {
    const startedAt = this.now()
    let listings: (AuctionListing | null)[]

    try {
      listings = await Promise.all(
        SOUL_CRYSTALS.map(({ itemName }) => this.fetchLowestListing(itemName))
      )
    } catch (error) {
      return this.keepLastPrices(error)
    }

    const crystals = SOUL_CRYSTALS.map((crystal, index) =>
      soulPriceOf(crystal, listings[index] ?? null)
    )
    const prices = { crystals }
    const expiresAt = startedAt + CACHE_TTL_MS
    this.cached = { prices, expiresAt }

    return prices
  }

  private keepLastPrices(error: unknown): SoulPrices {
    const last = this.cached
    const { kind } = soulPriceFailure(error)

    if (last === undefined || (kind !== 'unavailable' && kind !== 'timeout')) {
      throw error
    }

    const expiresAt = this.now() + STALE_RETRY_MS
    this.cached = { prices: last.prices, expiresAt }

    return last.prices
  }
}
