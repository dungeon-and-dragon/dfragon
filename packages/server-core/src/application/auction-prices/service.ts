import timers from 'node:timers/promises'
import { LRUCache } from 'lru-cache'
import PQueue from 'p-queue'
import type { LabItemPriceTarget } from '@dfragon/database'
import type {
  AuctionListing,
  FetchLowestLevelListing,
  FetchLowestListing,
  FindItem
} from './ports.js'
import type { AuctionPriceRepository } from './repository.js'

// 레벨 꼬리표 매물은 실험실 종류와 같은 아이템 종류만 받는다. 마법부여 카드와 보주는 레벨 꼬리표 매물이 없어 찾지 않는다.
const LEVEL_LISTING_TYPE_DETAILS: ReadonlyMap<string, string> = new Map([
  ['TITLE', '칭호'],
  ['CREATURE', '크리쳐'],
  ['AURA', '오라']
])
const AURA_CATEGORY = 'AURA'
// 오라는 경매장에 본체가 아니라 상자로만 올라, 오라 이름에 상자 이름을 붙인 매물을 받는다.
const AURA_BOX_SUFFIX = ' 오라 상자'

const PRICE_TTL_MS = 60 * 60 * 1000
const RETRY_MS = 60 * 1000
const PRICE_CONCURRENCY = 8
const MAX_WAIT_MS = 1500

type BoxListings = Map<string, Promise<AuctionListing | null>>

export function auctionBoxName(
  itemName: string,
  categories: readonly string[]
): string | undefined {
  if (categories.includes('TITLE') && itemName === '2027 한계를 정복한 자') {
    return '2027 각성의 서 칭호 상자'
  }

  if (
    categories.includes(AURA_CATEGORY) &&
    (itemName === '극한을 꿰뚫은 자' || itemName === '극한을 돌파한 자')
  ) {
    return '2027 각성의 서 오라 상자'
  }
}

type ItemPrice = {
  itemId: string | null
  itemRarity: string | null
  unitPrice: number | null
}

export class AuctionPriceService {
  private readonly queue = new PQueue({ concurrency: PRICE_CONCURRENCY })
  private readonly loading = new Map<string, { checkedAt: number; promise: Promise<void> }>()
  private readonly retryAt = new LRUCache<string, number>({ max: 2000 })
  private readonly saved = new LRUCache<string, { checkedAt: number; exchanged: boolean }>({
    max: 2000
  })
  private loadingTargets?: Promise<LabItemPriceTarget[]>
  private closed = false

  constructor(
    private readonly repository: AuctionPriceRepository,
    private readonly fetchLowestListing: FetchLowestListing,
    private readonly fetchLowestLevelListing: FetchLowestLevelListing,
    private readonly findItem: FindItem,
    private readonly reportSaveFailure: () => void,
    private readonly now: () => Date = () => new Date()
  ) {}

  private async lowestListing(
    itemName: string,
    categories: readonly string[],
    boxes: BoxListings
  ): Promise<AuctionListing | null> {
    const box = auctionBoxName(itemName, categories)
    if (box !== undefined) {
      const listing = boxes.get(box) ?? this.fetchLowestListing(box)
      boxes.set(box, listing)

      return listing
    }

    const listing = await this.fetchLowestListing(itemName)
    const itemTypeDetails = categories.flatMap((category) => {
      const typeDetail = LEVEL_LISTING_TYPE_DETAILS.get(category)

      if (typeDetail === undefined) {
        return []
      }

      return [typeDetail]
    })

    if (listing !== null || itemTypeDetails.length === 0) {
      return listing
    }

    const levelListing = await this.fetchLowestLevelListing(itemName, itemTypeDetails)

    if (levelListing !== null || !categories.includes(AURA_CATEGORY)) {
      return levelListing
    }

    return this.fetchLowestListing(`${itemName}${AURA_BOX_SUFFIX}`)
  }

  // 재화로 교환하는 아이템은 경매장을 부르지 않고, 경매장 매물이 없는 아이템과 함께 아이템 검색으로 아이콘만 찾는다.
  private async priceOf(
    { itemName, exchanged, categories }: LabItemPriceTarget,
    boxes: BoxListings
  ): Promise<ItemPrice> {
    if (!exchanged) {
      const listing = await this.lowestListing(itemName, categories, boxes)

      if (listing !== null) {
        return listing
      }
    }

    const item = await this.findItem(itemName)

    if (item === null) {
      return { itemId: null, itemRarity: null, unitPrice: null }
    }

    return { itemId: item.itemId, itemRarity: item.itemRarity, unitPrice: null }
  }

  private lastCheckedAt(target: LabItemPriceTarget): number {
    const stored = target.checkedAt?.getTime() ?? -Infinity
    // 대상 목록을 읽는 동안 다른 요청이 저장을 끝내면 DB에서 읽은 시각이 더 오래됐을 수 있다.
    const saved = this.saved.get(target.itemName)
    if (saved && saved.exchanged === target.exchanged) {
      return Math.max(stored, saved.checkedAt)
    }

    return stored
  }

  private dueTargets(targets: LabItemPriceTarget[], now: number) {
    const available = targets.filter(({ itemName }) => now >= (this.retryAt.get(itemName) ?? 0))
    const due = new Set<string>()
    const expectedAt = new Map<string, number>()
    for (const target of available) {
      const last = this.lastCheckedAt(target)
      const loading = this.loading.get(target.itemName)
      if (loading || now - last >= PRICE_TTL_MS) {
        due.add(target.itemName)
        expectedAt.set(target.itemName, loading?.checkedAt ?? now)
      } else {
        expectedAt.set(target.itemName, last)
      }
    }

    // 기본 이름을 갱신하면 그보다 오래된 변형은 공개 최저가에서 빠진다. 같은 시각으로 함께
    // 갱신하되, 일부만 실패했다면 다음 요청에서 기본 이름보다 오래된 변형을 다시 확인한다.

    return available.filter(({ itemName, baseName }) => {
      if (due.has(itemName)) {
        return true
      }

      if (!baseName) {
        return false
      }

      return (expectedAt.get(itemName) ?? -Infinity) < (expectedAt.get(baseName) ?? -Infinity)
    })
  }

  async refresh(accept: (target: LabItemPriceTarget) => boolean = () => true): Promise<void> {
    this.loadingTargets ??= this.repository.readTargets().finally(() => {
      this.loadingTargets = undefined
    })
    const targets = await this.loadingTargets
    const now = this.now().getTime()
    const due = this.dueTargets(targets.filter(accept), now)
    // 변형 재시도가 진행 중이면 저장을 이미 시작했을 수도 있다. 기본 이름과 나머지 변형은
    // 그 묶음에서 가장 먼저 시작한 조회 시각을 써서 먼저 저장된 변형도 최저가에 포함한다.
    const groupStarts = new Map<string, number>()
    for (const { itemName, baseName } of due) {
      const loading = this.loading.get(itemName)
      if (baseName && loading) {
        const start = Math.min(groupStarts.get(baseName) ?? now, loading.checkedAt)
        groupStarts.set(baseName, start)
      }
    }

    const boxes: BoxListings = new Map()
    const pending: Promise<void>[] = []
    for (const target of due) {
      const name = target.itemName
      let loading = this.loading.get(name)
      if (!loading) {
        const checkedAt = groupStarts.get(target.baseName ?? name) ?? now
        const promise = this.queue
          .add(() => this.update(target, checkedAt, boxes))
          .finally(() => {
            this.loading.delete(name)
          })
        loading = { checkedAt, promise }
        this.loading.set(name, loading)
      }
      pending.push(loading.promise)
    }
    if (pending.length === 0) {
      return
    }

    // 목록이 크거나 점검 중이면 저장된 값으로 먼저 응답하고, 공유 중인 조회는 계속한다.
    await Promise.race([
      Promise.all(pending),
      timers.setTimeout(MAX_WAIT_MS, undefined, { ref: false })
    ])
  }

  private async update(
    target: LabItemPriceTarget,
    checkedAt: number,
    boxes: BoxListings
  ): Promise<void> {
    if (this.closed) {
      return
    }
    let price: ItemPrice
    try {
      price = await this.priceOf(target, boxes)
    } catch {
      // 매물이 없는 정상 응답과 달리 조회 실패는 가격, 확인 시각과 이력을 바꾸지 않는다.
      this.retryAt.set(target.itemName, this.now().getTime() + RETRY_MS)

      return
    }
    try {
      const timestamp = new Date(checkedAt)
      await this.repository.record({ itemName: target.itemName, ...price, checkedAt: timestamp })
    } catch {
      this.retryAt.set(target.itemName, this.now().getTime() + RETRY_MS)
      this.reportSaveFailure()

      return
    }

    this.saved.set(target.itemName, { checkedAt, exchanged: target.exchanged })
  }

  async close(): Promise<void> {
    this.closed = true
    await this.queue.onIdle()
  }
}
