import { parseProfessionsCatalog } from '@dfragon/lib/professions'
import PQueue from 'p-queue'
import { ProfessionFailure } from '#domain/professions/index.js'
import type { ProfessionPriceDependencies } from './ports.js'
import { RecipeViews } from './recipe-views.js'
import type { ReadRecipeVisibility } from './repository.js'

const CATALOG_TTL_MS = 10 * 60 * 1000
const CATALOG_RETRY_MS = 60 * 1000
const PRICE_CONCURRENCY = 8
const PRICE_TTL_MS = 24 * 60 * 60 * 1000
const STALE_RETRY_MS = 15 * 60 * 1000
const RECIPE_VISIBILITY_TTL_MS = 60 * 1000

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

interface CachedCatalog {
  items: Map<string, TradeableItem>
  recipeKeys: readonly string[]
}

interface RecipeVisibilitySnapshot {
  expiresAt: number
  result: Promise<{ recipeKeys: string[]; visibleKeys: ReadonlySet<string> }>
}

export class ProfessionsService {
  private readonly queue = new PQueue({ concurrency: PRICE_CONCURRENCY })
  private readonly recipeViews = new RecipeViews()
  private readonly now: () => number
  #catalog?: CachedCatalog
  private catalogExpiresAt = 0
  #loadingCatalog?: Promise<CachedCatalog>
  #recipeVisibility?: RecipeVisibilitySnapshot

  constructor(
    private readonly readVisibility: ReadRecipeVisibility | undefined,
    private readonly prices: ProfessionPriceDependencies
  ) {
    this.now = prices.now ?? Date.now
  }

  async visibleRecipes() {
    const { recipeKeys, visibleKeys } = await this.#getRecipeVisibility(true)
    const popularRecipeKeys = this.recipeViews.rank(visibleKeys, this.now())

    if (popularRecipeKeys.length > 0) {
      return { recipeKeys, popularRecipeKeys }
    }

    return { recipeKeys }
  }

  async recordRecipeView(recipeKey: string) {
    const { visibleKeys } = await this.#getRecipeVisibility(false)

    if (!visibleKeys.has(recipeKey)) {
      throw new ProfessionFailure('recipeViewRequest')
    }

    this.recipeViews.record(recipeKey, this.now())
  }

  #getRecipeVisibility(refresh: boolean) {
    const cached = this.#recipeVisibility

    if (
      cached &&
      (cached.expiresAt === Number.POSITIVE_INFINITY || (!refresh && this.now() < cached.expiresAt))
    ) {
      return cached.result
    }

    const result = this.loadVisibleRecipeKeys()
      .then((recipeKeys) => {
        const visibleKeys = new Set(recipeKeys)

        return { recipeKeys, visibleKeys }
      })
      .finally(() => {
        snapshot.expiresAt = this.now() + RECIPE_VISIBILITY_TTL_MS
      })

    const snapshot: RecipeVisibilitySnapshot = { expiresAt: Number.POSITIVE_INFINITY, result }
    this.#recipeVisibility = snapshot

    return snapshot.result
  }

  private async loadVisibleRecipeKeys() {
    if (!this.readVisibility) {
      throw new ProfessionFailure('visibility')
    }

    let rows

    try {
      rows = await this.readVisibility()
    } catch (cause) {
      throw new ProfessionFailure('visibility', { cause })
    }

    if (rows.length === 0 && this.prices.showAllRecipesWhenEmpty === true) {
      const catalog = await this.#getCatalog()

      return [...catalog.recipeKeys]
    }

    return rows.filter((row) => row.shown).map((row) => row.recipeKey)
  }

  async getPrices(itemKeys: readonly string[]) {
    const { items } = await this.#getCatalog()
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

    if (
      entries.every(([, price]) => price.status === 'unavailable') &&
      this.prices.isMaintenance?.()
    ) {
      throw new ProfessionFailure('unavailable')
    }

    const prices = Object.fromEntries(entries)

    return { prices }
  }

  async #getCatalog() {
    if (this.#catalog && this.now() < this.catalogExpiresAt) {
      return this.#catalog
    }

    this.#loadingCatalog ??= this.loadCatalog().finally(() => {
      this.#loadingCatalog = undefined
    })

    return this.#loadingCatalog
  }

  private async loadCatalog() {
    let catalog

    try {
      catalog = parseProfessionsCatalog(await this.prices.fetchCatalog())

      if (!catalog) {
        throw new Error('Invalid profession catalog')
      }
    } catch (cause) {
      if (!this.#catalog) {
        throw new ProfessionFailure('catalog', { cause })
      }

      this.catalogExpiresAt = this.now() + CATALOG_RETRY_MS

      return this.#catalog
    }

    const items = new Map<string, TradeableItem>()

    for (const { key, tradeable, name, neopleItemId } of Object.values(catalog.items)) {
      if (!tradeable || neopleItemId === null) {
        continue
      }

      // 번들이 바뀌어도 같은 아이템의 캐시와 진행 중인 요청은 이어 쓴다.
      const last = this.#catalog?.items.get(key)
      const unchanged = last?.neopleItemId === neopleItemId && last.name === name
      const item = unchanged ? last : { name, neopleItemId }

      items.set(key, item)
    }

    const recipeKeys = catalog.recipes.map((recipe) => recipe.recipeKey).sort()
    this.#catalog = { items, recipeKeys }
    this.catalogExpiresAt = this.now() + CATALOG_TTL_MS

    return this.#catalog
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
