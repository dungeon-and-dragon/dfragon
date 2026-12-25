import { parseProfessionsCatalog } from '@dfragon/lib/professions'
import PQueue from 'p-queue'
import { ProfessionFailure } from '#domain/professions/index.js'
import type { ProfessionPriceDependencies } from './ports.js'
import type { ReadRecipeVisibility } from './repository.js'

const CATALOG_TTL_MS = 10 * 60 * 1000
const CATALOG_RETRY_MS = 60 * 1000
const PRICE_CONCURRENCY = 8
const PRICE_TTL_MS = 24 * 60 * 60 * 1000
const STALE_RETRY_MS = 15 * 60 * 1000

type ProfessionPrice = { checkedAt: string } & (
  | { status: 'ok'; unitPrice: number }
  | { status: 'no_listing' | 'unavailable'; unitPrice: null }
)

interface TradeableItem {
  name: string
  neopleItemId: string
  cached?: { price: ProfessionPrice; expiresAt: number }
  loading?: Promise<ProfessionPrice>
}

export class ProfessionsService {
  private readonly queue = new PQueue({ concurrency: PRICE_CONCURRENCY })
  private readonly now: () => number
  private items?: Map<string, TradeableItem>
  private catalogExpiresAt = 0
  private loadingCatalog?: Promise<Map<string, TradeableItem>>

  constructor(
    private readonly readVisibility: ReadRecipeVisibility | undefined,
    private readonly prices: ProfessionPriceDependencies
  ) {
    this.now = prices.now ?? Date.now
  }

  async visibleRecipes() {
    if (!this.readVisibility) {
      throw new ProfessionFailure('visibility')
    }

    try {
      const rows = await this.readVisibility()
      const recipeKeys = rows.filter((row) => row.shown).map((row) => row.recipeKey)

      return { recipeKeys }
    } catch (cause) {
      throw new ProfessionFailure('visibility', { cause })
    }
  }

  async getPrices(itemKeys: readonly string[]) {
    const items = await this.getTradeableItems()
    // 요청 전체를 검증한 뒤에만 경매장 조회를 시작한다.
    const requested = [...new Set(itemKeys)].map((key) => {
      const item = items.get(key)

      if (!item) {
        throw new ProfessionFailure('request')
      }

      return { key, item }
    })

    const entries = await Promise.all(
      requested.map(async ({ key, item }) => [key, await this.getPrice(item)] as const)
    )
    const prices = Object.fromEntries(entries)

    return { prices }
  }

  private async getTradeableItems() {
    if (this.items && this.now() < this.catalogExpiresAt) {
      return this.items
    }

    this.loadingCatalog ??= this.loadCatalog().finally(() => {
      this.loadingCatalog = undefined
    })

    return this.loadingCatalog
  }

  private async loadCatalog() {
    let catalog

    try {
      catalog = parseProfessionsCatalog(await this.prices.fetchCatalog())

      if (!catalog) {
        throw new Error('Invalid profession catalog')
      }
    } catch (cause) {
      if (!this.items) {
        throw new ProfessionFailure('catalog', { cause })
      }

      this.catalogExpiresAt = this.now() + CATALOG_RETRY_MS

      return this.items
    }

    const items = new Map<string, TradeableItem>()

    for (const { key, tradeable, name, neopleItemId } of Object.values(catalog.items)) {
      if (!tradeable || neopleItemId === null) {
        continue
      }

      // 번들이 바뀌어도 같은 아이템의 캐시와 진행 중인 요청은 이어 쓴다.
      const last = this.items?.get(key)
      const unchanged = last?.neopleItemId === neopleItemId && last.name === name
      const item = unchanged ? last : { name, neopleItemId }

      items.set(key, item)
    }

    this.items = items
    this.catalogExpiresAt = this.now() + CATALOG_TTL_MS

    return items
  }

  private async getPrice(item: TradeableItem) {
    if (item.cached && this.now() < item.cached.expiresAt) {
      return item.cached.price
    }

    item.loading ??= this.queue
      .add(() => this.loadPrice(item))
      .finally(() => {
        item.loading = undefined
      })

    return item.loading
  }

  private async loadPrice(item: TradeableItem): Promise<ProfessionPrice> {
    let listing

    try {
      listing = await this.prices.fetchLowestListing(item.name, item.neopleItemId)
    } catch {
      if (item.cached) {
        item.cached.expiresAt = this.now() + STALE_RETRY_MS

        return item.cached.price
      }

      const checkedAt = new Date(this.now()).toISOString()

      return { status: 'unavailable', unitPrice: null, checkedAt }
    }

    const now = this.now()
    const checkedAt = new Date(now).toISOString()
    const price: ProfessionPrice = listing
      ? { status: 'ok', unitPrice: listing.unitPrice, checkedAt }
      : { status: 'no_listing', unitPrice: null, checkedAt }
    const expiresAt = now + PRICE_TTL_MS

    item.cached = { price, expiresAt }

    return price
  }
}
