import {
  AWAKENING,
  FOREST_BAND,
  PACKAGE_INTERVAL_MS,
  type PackageQuoteHistoryEntry
} from '@dfragon/lib/package-analysis'
import type { PublicSitePosts } from '#application/site-posts/index.js'
import type { AuctionMarketPrices } from '@dfragon/server-core/application/auction-prices/ports.js'
import PQueue from 'p-queue'
import {
  type PublishedPackage,
  PackagePriceFailure,
  packageMarketManifest
} from '#domain/package-prices/index.js'
import type { PackagePriceDependencies } from './ports.js'

const SALE_END = Date.parse(FOREST_BAND.saleEndsAt)
const AWAKENING_START = Date.parse(AWAKENING.saleStartsAt)
const AWAKENING_END = Date.parse(AWAKENING.saleEndsAt)
const AWAKENING_ITEM_IDS = Object.keys(AWAKENING.items)
const PRICE_CONCURRENCY = 8
const PRICE_TTL_MS = 60 * 60 * 1000

export type PackageHistoryValue = number | null | 'missing'

export interface PackageHistorySeries {
  readonly listing: readonly PackageHistoryValue[]
  readonly sales: readonly PackageHistoryValue[]
}

function buildAwakeningHistory(entries: readonly PackageQuoteHistoryEntry[]) {
  const validEntries: {
    marketId: string
    kind: 'listing' | 'sales'
    gold: number | null
    slotMs: number
  }[] = []

  for (const entry of entries) {
    if (!Object.hasOwn(AWAKENING.items, entry.marketId)) {
      continue
    }

    const slotMs = Date.parse(entry.scheduledAt)

    if (
      !Number.isFinite(slotMs) ||
      slotMs < AWAKENING_START ||
      slotMs >= AWAKENING_END ||
      slotMs % PACKAGE_INTERVAL_MS !== 0
    ) {
      continue
    }

    validEntries.push({
      marketId: entry.marketId,
      kind: entry.kind,
      gold: entry.gold,
      slotMs
    })
  }

  if (!validEntries.length) {
    const emptyItems = Object.fromEntries(
      AWAKENING_ITEM_IDS.map((id) => [id, { listing: [], sales: [] }])
    ) as Record<string, PackageHistorySeries>

    return {
      observedFrom: null,
      scheduledAt: [] as string[],
      items: emptyItems
    }
  }

  let minSlot = validEntries[0].slotMs
  let maxSlot = validEntries[0].slotMs

  for (const entry of validEntries) {
    if (entry.slotMs < minSlot) {
      minSlot = entry.slotMs
    }

    if (entry.slotMs > maxSlot) {
      maxSlot = entry.slotMs
    }
  }

  const slotCount = Math.floor((maxSlot - minSlot) / PACKAGE_INTERVAL_MS) + 1
  const scheduledAt: string[] = []

  for (let index = 0; index < slotCount; index++) {
    scheduledAt.push(new Date(minSlot + index * PACKAGE_INTERVAL_MS).toISOString())
  }

  const series = new Map<string, { listing: PackageHistoryValue[]; sales: PackageHistoryValue[] }>()

  for (const id of AWAKENING_ITEM_IDS) {
    series.set(id, {
      listing: Array<PackageHistoryValue>(slotCount).fill('missing'),
      sales: Array<PackageHistoryValue>(slotCount).fill('missing')
    })
  }

  for (const entry of validEntries) {
    const index = Math.floor((entry.slotMs - minSlot) / PACKAGE_INTERVAL_MS)
    const target = series.get(entry.marketId)

    if (!target || index < 0 || index >= slotCount) {
      continue
    }

    if (entry.kind === 'listing') {
      target.listing[index] = entry.gold
    } else {
      target.sales[index] = entry.gold
    }
  }

  const items = Object.fromEntries(series) as Record<string, PackageHistorySeries>

  return {
    observedFrom: scheduledAt[0],
    scheduledAt,
    items
  }
}

type Quote<T, Empty extends string> =
  | ({ status: 'ok' | 'stale'; checkedAt: string } & T)
  | { status: Empty; checkedAt: string }
  | { status: 'unavailable'; checkedAt: null }

interface Prices {
  listing: Quote<{ unitPrice: number }, 'no_listing'>
  sales: Quote<{ medianUnitPrice: number; sampleCount: number; lastSoldAt: string }, 'no_sales'>
}

interface MarketItem {
  cached?: { prices: Prices; expiresAt: number }
  loading?: Promise<Prices>
}

function listingPrice(
  result: AuctionMarketPrices['listing'] | undefined,
  checkedAt: string,
  previous?: Prices['listing']
): Prices['listing'] {
  if (result?.status === 'ok') {
    return { status: 'ok', unitPrice: result.unitPrice, checkedAt }
  }

  if (result?.status === 'no_listing') {
    return { status: 'no_listing', checkedAt }
  }

  if (previous?.status === 'no_listing') {
    return previous
  }

  if (previous?.status === 'ok' || previous?.status === 'stale') {
    return { ...previous, status: 'stale' }
  }

  return { status: 'unavailable', checkedAt: null }
}

function salePrice(
  result: AuctionMarketPrices['sales'] | undefined,
  checkedAt: string,
  previous?: Prices['sales']
): Prices['sales'] {
  if (result?.status === 'ok') {
    const { medianUnitPrice, sampleCount, lastSoldAt: soldAt } = result
    const lastSoldAt = soldAt.toISOString()

    return { status: 'ok', medianUnitPrice, sampleCount, lastSoldAt, checkedAt }
  }

  if (result?.status === 'no_sales') {
    return { status: 'no_sales', checkedAt }
  }

  if (previous?.status === 'no_sales') {
    return previous
  }

  if (previous?.status === 'ok' || previous?.status === 'stale') {
    return { ...previous, status: 'stale' }
  }

  return { status: 'unavailable', checkedAt: null }
}

export class PackagePricesService {
  readonly #dependencies: PackagePriceDependencies
  readonly #now: () => number
  readonly #queue = new PQueue({ concurrency: PRICE_CONCURRENCY })
  readonly #items = new Map<string, MarketItem>()
  readonly #hasPublishedAnalysis: PublicSitePosts['hasPublishedAnalysis'] | undefined
  #loadingManifest?: Promise<PublishedPackage[]>

  constructor(
    dependencies: PackagePriceDependencies,
    hasPublishedAnalysis: PublicSitePosts['hasPublishedAnalysis'] | undefined
  ) {
    this.#hasPublishedAnalysis = hasPublishedAnalysis
    this.#dependencies = dependencies
    this.#now = dependencies.now ?? Date.now
  }

  async getSnapshot(slug: string, revision: string) {
    if (slug !== AWAKENING.slug || revision !== AWAKENING.revision) {
      throw new PackagePriceFailure('notFound')
    }
    const { readQuotes, readGoldRate } = this.#dependencies
    if (!readQuotes || !this.#hasPublishedAnalysis) {
      throw new PackagePriceFailure('unavailable')
    }
    const published = await this.#hasPublishedAnalysis(slug).catch(() => {
      throw new PackagePriceFailure('unavailable')
    })
    if (!published) {
      throw new PackagePriceFailure('notFound')
    }
    const [quotes, goldRate] = await Promise.all([
      readQuotes(slug, revision).catch(() => {
        throw new PackagePriceFailure('unavailable')
      }),
      readGoldRate?.(slug, new Date(AWAKENING.saleStartsAt), new Date(AWAKENING.saleEndsAt)).catch(
        () => null
      ) ?? null
    ])

    return { slug, revision, quotes, goldRate }
  }

  async getHistory(slug: string, revision: string) {
    if (slug !== AWAKENING.slug || revision !== AWAKENING.revision) {
      throw new PackagePriceFailure('notFound')
    }

    const { readHistory } = this.#dependencies

    if (!readHistory || !this.#hasPublishedAnalysis) {
      throw new PackagePriceFailure('unavailable')
    }

    const published = await this.#hasPublishedAnalysis(slug).catch(() => {
      throw new PackagePriceFailure('unavailable')
    })

    if (!published) {
      throw new PackagePriceFailure('notFound')
    }

    const entries = await readHistory(slug, revision, {
      from: new Date(AWAKENING.saleStartsAt),
      to: new Date(AWAKENING.saleEndsAt)
    }).catch(() => {
      throw new PackagePriceFailure('unavailable')
    })

    const { observedFrom, scheduledAt, items } = buildAwakeningHistory(entries)
    const ended = this.#now() >= AWAKENING_END

    return {
      slug,
      revision,
      observedFrom,
      ended,
      scheduledAt,
      items
    }
  }

  async getPrices(slug: string, revision: string) {
    if (slug !== FOREST_BAND.slug || this.#now() >= SALE_END) {
      throw new PackagePriceFailure('notFound')
    }

    this.#loadingManifest ??= this.#loadManifest().finally(() => {
      this.#loadingManifest = undefined
    })

    const packages = await this.#loadingManifest
    const entry = packages.find((item) => item.slug === slug && item.revision === revision)

    if (!entry) {
      throw new PackagePriceFailure('notFound')
    }

    if (!this.#hasPublishedAnalysis) {
      throw new PackagePriceFailure('manifest')
    }

    // 글 주소를 바꿔도 시세 주소에는 코드에 등록한 분석 키만 쓴다.
    const published = await this.#hasPublishedAnalysis(slug).catch(() => {
      throw new PackagePriceFailure('manifest')
    })

    if (!published || this.#now() >= SALE_END) {
      throw new PackagePriceFailure('notFound')
    }

    const entries = await Promise.all(
      entry.itemIds.map(async (itemId) => {
        const item = this.#items.get(itemId) ?? {}
        this.#items.set(itemId, item)

        return [itemId, await this.#getPrice(itemId, item)] as const
      })
    )

    if (this.#now() >= SALE_END) {
      throw new PackagePriceFailure('notFound')
    }

    const allUnavailable = entries.every(
      ([, { listing, sales }]) => listing.status === 'unavailable' && sales.status === 'unavailable'
    )

    if (allUnavailable) {
      throw new PackagePriceFailure('unavailable')
    }

    const prices = Object.fromEntries(entries)

    return { slug, revision, prices }
  }

  async #loadManifest() {
    try {
      const { packages } = packageMarketManifest.parse(await this.#dependencies.fetchManifest())
      const allowed = new Set(packages.flatMap((entry) => entry.itemIds))
      const now = this.#now()

      for (const [itemId, item] of this.#items) {
        const expired = !item.cached || now >= item.cached.expiresAt

        if (expired && !item.loading && !allowed.has(itemId)) {
          this.#items.delete(itemId)
        }
      }

      return packages
    } catch {
      throw new PackagePriceFailure('manifest')
    }
  }

  async #getPrice(itemId: string, item: MarketItem) {
    if (item.cached && this.#now() < item.cached.expiresAt) {
      return item.cached.prices
    }

    item.loading ??= this.#queue
      .add(() => this.#loadPrice(itemId, item))
      .finally(() => {
        item.loading = undefined
      })

    return item.loading
  }

  async #loadPrice(itemId: string, item: MarketItem) {
    if (this.#now() >= SALE_END) {
      throw new PackagePriceFailure('notFound')
    }

    let result

    try {
      result = await this.#dependencies.fetchPrices(itemId)
    } catch {
      // 점검 차단 등으로 두 시세를 모두 받지 못해도 다른 아이템은 그대로 반환한다.
    }

    const now = this.#now()
    const checkedAt = new Date(now).toISOString()
    const previous = item.cached?.prices
    const listing = listingPrice(result?.listing, checkedAt, previous?.listing)
    const sales = salePrice(result?.sales, checkedAt, previous?.sales)
    const prices = { listing, sales }

    // 두 조회가 모두 실패하면 이전 가격의 만료 시각을 연장하지 않고 다음 방문에 다시 조회한다.
    const listingUpdated =
      result?.listing.status === 'ok' || result?.listing.status === 'no_listing'
    const salesUpdated = result?.sales.status === 'ok' || result?.sales.status === 'no_sales'

    if (listingUpdated || salesUpdated) {
      // 한쪽만 점검에 걸렸다면 받은 가격은 보존하되 점검 종료 뒤 바로 갱신한다.
      const interrupted = (!listingUpdated || !salesUpdated) && this.#dependencies.isMaintenance?.()
      const expiresAt = interrupted ? now : now + PRICE_TTL_MS
      item.cached = { prices, expiresAt }
    }

    return prices
  }
}
