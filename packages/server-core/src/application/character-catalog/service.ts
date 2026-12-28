import DataLoader from 'dataloader'
import { LRUCache } from 'lru-cache'
import {
  CATALOG_LIMITS,
  isCatalogPayload,
  unavailableDetail,
  type CatalogDetail
} from '#domain/character-catalog/index.js'
import type { CharacterPayload } from '#domain/character-detail/index.js'
import type { CatalogDetailCache, CharacterCatalog, FetchCatalog } from './ports.js'

const CATALOG_CACHE_TTL_MS = 24 * 60 * 60 * 1000
// One catalog item is about 1KB of JSON, so 10,000 items keep the cache near 10MB.
const CATALOG_CACHE_MAX_ITEMS = 10_000

interface FetchedCatalogItem {
  data: CharacterPayload
  fetchedAt: Date
}

function waitForAbort(signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    signal.addEventListener('abort', () => resolve(), { once: true })
  })
}

export class CatalogService implements CharacterCatalog {
  private readonly shutdown = new AbortController()
  private readonly pendingBatches = new Set<Promise<unknown>>()
  private readonly batches: DataLoader<string, FetchedCatalogItem | undefined>
  private readonly items: LRUCache<string, FetchedCatalogItem>

  constructor(
    private readonly fetchCatalog: FetchCatalog,
    private readonly persistentCache?: CatalogDetailCache
  ) {
    const storedBatches = persistentCache
      ? new DataLoader<string, FetchedCatalogItem | undefined>(
          (itemIds) => this.trackBatch(this.readStoredItems(persistentCache, itemIds)),
          { cache: false, maxBatchSize: CATALOG_LIMITS.maximumReferencesPerLoad }
        )
      : undefined

    this.batches = new DataLoader<string, FetchedCatalogItem | undefined>(
      (itemIds) => this.trackBatch(this.fetchItems(itemIds)),
      // The cache below already shares in-flight lookups by item ID.
      { cache: false, maxBatchSize: CATALOG_LIMITS.maximumBatchKeys }
    )

    // A rejected or undefined fetch leaves no entry, so failed and missing items are fetched again.
    this.items = new LRUCache<string, FetchedCatalogItem>({
      max: CATALOG_CACHE_MAX_ITEMS,
      fetchMethod: storedBatches
        ? async (itemId) => {
            const stored = await storedBatches.load(itemId)
            const item = stored ?? this.batches.load(itemId)

            return item
          }
        : (itemId) => this.batches.load(itemId)
    })
  }

  private async trackBatch<T>(batch: Promise<T>): Promise<T> {
    this.pendingBatches.add(batch)
    try {
      return await batch
    } finally {
      this.pendingBatches.delete(batch)
    }
  }

  private async readStoredItems(cache: CatalogDetailCache, itemIds: readonly string[]) {
    this.shutdown.signal.throwIfAborted()
    const since = new Date(Date.now() - CATALOG_CACHE_TTL_MS)
    let rows: Awaited<ReturnType<CatalogDetailCache['read']>>
    try {
      rows = await cache.read(itemIds, since)
    } catch {
      // A cache read failure leaves all of these items eligible for lookup from Neople.
      return itemIds.map(() => undefined)
    }

    this.shutdown.signal.throwIfAborted()
    const now = Date.now()
    const storedItems = new Map<string, FetchedCatalogItem>()

    for (const { itemId, data, fetchedAt } of rows) {
      const time = fetchedAt instanceof Date ? fetchedAt.getTime() : NaN
      if (time > now - CATALOG_CACHE_TTL_MS && time <= now && isCatalogPayload(data, itemId)) {
        storedItems.set(itemId, { data, fetchedAt })
      }
    }

    return itemIds.map((itemId) => storedItems.get(itemId))
  }

  private async fetchItems(itemIds: readonly string[]) {
    // A shared batch only stops when the service shuts down.
    this.shutdown.signal.throwIfAborted()
    const payloads = await this.fetchCatalog([...itemIds], this.shutdown.signal)
    this.shutdown.signal.throwIfAborted()
    const fetchedAt = new Date()
    const items = itemIds.map((itemId) => {
      const data = payloads.get(itemId)
      if (data === undefined) {
        return undefined
      }

      return { itemId, data, fetchedAt }
    })

    if (this.persistentCache) {
      const entries = items
        .filter((item) => item !== undefined)
        .filter(({ data, itemId }) => isCatalogPayload(data, itemId))

      if (entries.length > 0) {
        try {
          await this.persistentCache.record(entries)
        } catch {
          // The fetched items are usable even when the durable cache cannot be written.
        }
      }
    }

    return items
  }

  async load(itemIds: string[], requestSignal: AbortSignal): Promise<Map<string, CatalogDetail>> {
    const unique = [...new Set(itemIds)]
    const details = new Map<string, CatalogDetail>(
      unique.map((itemId) => [itemId, unavailableDetail])
    )

    requestSignal.throwIfAborted()

    if (unique.length === 0) {
      return details
    }

    // A malformed upstream character cannot turn a public request into unbounded fan-out.
    const bounded = unique.slice(0, CATALOG_LIMITS.maximumReferencesPerLoad)
    const loading = Promise.all(
      bounded.map(async (itemId) => {
        try {
          const cached = this.items.peek(itemId)
          const expired =
            cached !== undefined && cached.fetchedAt.getTime() <= Date.now() - CATALOG_CACHE_TTL_MS
          const item = await this.items.fetch(itemId, { forceRefresh: expired })
          if (item !== undefined) {
            const fetchedAt = item.fetchedAt.toISOString()
            details.set(itemId, { data: item.data, fetchedAt, status: 'fresh' })
          }
        } catch {
          // A failed lookup leaves the reference unavailable; the character response still succeeds.
        }
      })
    )

    // A disconnected request stops waiting; its lookups still fill the cache for later requests.
    await Promise.race([loading, waitForAbort(requestSignal)])
    requestSignal.throwIfAborted()

    return details
  }

  async close(): Promise<void> {
    this.shutdown.abort()
    await Promise.allSettled([...this.pendingBatches])
  }
}
