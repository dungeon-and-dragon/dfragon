import { AWAKENING, PACKAGE_INTERVAL_MS, type PackageQuote } from '@dfragon/lib/package-analysis'
import type { FetchAuctionMarketPrices } from '@dfragon/server-core/application/auction-prices/ports.js'
import { z } from 'zod'
import { defineJob, NEOPLE_APIS } from '#application/jobs/index.js'

export type PackageMarket = {
  findId: (name: string) => Promise<string | null>
  fetchPrices: FetchAuctionMarketPrices
}

const SCHEDULE_WINDOW_MS = 60_000
const start = Date.parse(AWAKENING.saleStartsAt)
const end = Date.parse(AWAKENING.saleEndsAt)

export function createPackagePriceJob(
  market: PackageMarket,
  save: (
    slug: string,
    revision: string,
    quotes: PackageQuote[],
    scheduledAt: Date | null
  ) => Promise<number>,
  now = Date.now
) {
  return defineJob({
    name: 'package-market',
    displayName: '주또주 패키지 시세 수집',
    description:
      '판매 기간에 매시 정각마다 구성품의 최저 등록가와 최근 거래가를 저장하고 시간별 이력을 기록합니다. 판매가 끝나면 마지막 시세를 보관합니다.',
    schedule: '0 * * * *',
    catchup: false,
    argsSchema: z.strictObject({}),
    delayMinutes: 5,
    neopleApi: NEOPLE_APIS.packageMarket,
    async run(_args, { reportProgress, trigger }) {
      const began = now()
      const slot = began - (began % PACKAGE_INTERVAL_MS)
      const cutoff = Math.min(end, slot + PACKAGE_INTERVAL_MS)

      if (
        began < start ||
        began >= end ||
        (trigger === 'schedule' && began - slot >= SCHEDULE_WINDOW_MS)
      ) {
        return { checked: 0, updated: 0 }
      }

      const entries = Object.entries(AWAKENING.items)
      const quotes: PackageQuote[] = []
      let checked = 0

      for (const [marketId, name] of entries) {
        if (now() >= cutoff) {
          break
        }

        const itemId = await market.findId(name).catch(() => null)
        reportProgress(++checked, entries.length)

        if (!itemId || now() >= cutoff) {
          continue
        }

        const result = await market.fetchPrices(itemId).catch(() => null)
        const at = now()

        if (!result || at < slot || at >= cutoff) {
          continue
        }

        const checkedAt = new Date(at).toISOString()
        const { listing, sales } = result

        if (listing.status === 'ok' || listing.status === 'no_listing') {
          const gold = listing.status === 'ok' ? listing.unitPrice : null
          quotes.push({ marketId, checkedAt, kind: 'listing', gold })
        }

        if (sales.status === 'ok' || sales.status === 'no_sales') {
          const gold = sales.status === 'ok' ? sales.medianUnitPrice : null
          quotes.push({ marketId, checkedAt, kind: 'sales', gold })
        }
      }

      if (!quotes.length) {
        if (now() < cutoff) {
          throw new Error('패키지 구성품의 시세를 확인할 수 없습니다.')
        }

        return { checked, updated: 0 }
      }

      const scheduledAt = trigger === 'schedule' ? new Date(slot) : null
      const updated = await save(AWAKENING.slug, AWAKENING.revision, quotes, scheduledAt)

      return { checked, updated }
    }
  })
}
