import { setTimeout } from 'node:timers/promises'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import type { AuctionSale, FetchLastAuctionSale, FindGameItem } from './ports.js'

const SALE_CACHE_MAX = 2000
const SALE_TTL_MS = 60 * 60 * 1000
const SALE_RETRY_MS = 60 * 1000
const SALE_CONCURRENCY = 8
const MAX_WAIT_MS = 1500

export type SaleTarget = { key: string; itemName?: string }

export class LabItemSales {
  private readonly cached = new LRUCache<string, { sale: AuctionSale | null }>({
    max: SALE_CACHE_MAX,
    ttl: SALE_TTL_MS
  })
  private readonly pending = new Map<string, Promise<void>>()
  private readonly queue = new PQueue({ concurrency: SALE_CONCURRENCY })
  private closed = false

  constructor(
    private readonly fetchSale: FetchLastAuctionSale,
    private readonly findItem: FindGameItem
  ) {}

  private async latest({ key, itemName }: SaleTarget): Promise<AuctionSale | null> {
    if (itemName === undefined) {
      return await this.fetchSale(key)
    }

    const item = await this.findItem(itemName)
    if (item === null) {
      return null
    }

    return await this.fetchSale(item.itemId)
  }

  private load(target: SaleTarget): Promise<void> | undefined {
    const { key } = target
    if (this.cached.get(key) !== undefined) {
      return undefined
    }

    const pending = this.pending.get(key)
    if (pending !== undefined) {
      return pending
    }

    const task = this.queue
      .add(async () => {
        if (this.closed) {
          return
        }

        try {
          this.cached.set(key, { sale: await this.latest(target) })
        } catch {
          this.cached.set(key, { sale: null }, { ttl: SALE_RETRY_MS })
        }
      })
      .finally(() => this.pending.delete(key))
    this.pending.set(key, task)

    return task
  }

  async get(
    targets: readonly SaleTarget[],
    signal: AbortSignal
  ): Promise<Map<string, AuctionSale>> {
    signal.throwIfAborted()
    const unique = new Map(targets.map((target) => [target.key, target]))
    const pending = [...unique.values()].flatMap((target) => this.load(target) ?? [])

    if (pending.length > 0) {
      await Promise.race([Promise.all(pending), setTimeout(MAX_WAIT_MS, undefined, { ref: false })])
      signal.throwIfAborted()
    }

    const sales = new Map<string, AuctionSale>()
    for (const key of unique.keys()) {
      const sale = this.cached.get(key)?.sale
      if (sale != null) {
        sales.set(key, sale)
      }
    }

    return sales
  }

  async close(): Promise<void> {
    this.closed = true
    await this.queue.onIdle()
  }
}
