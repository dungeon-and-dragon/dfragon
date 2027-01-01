import type { GoldExchangeRate, JobRunSummary } from '@dfragon/database'
import { AWAKENING } from '@dfragon/lib/package-analysis'
import { z } from 'zod'
import { defineJob } from '#application/jobs/index.js'
import { summarizeGoldExchangeRates } from '#domain/gold-exchange-rates/index.js'

const SALE_START = Date.parse(AWAKENING.saleStartsAt)
const SALE_END = Date.parse(AWAKENING.saleEndsAt)
const HOUR_MS = 60 * 60 * 1000
const KST_OFFSET_MS = 9 * HOUR_MS
const SCHEDULE_INTERVAL_MS = 6 * HOUR_MS
const SCHEDULE_WINDOW_MS = 60_000

type GoldExchangeRateDependencies = {
  readListings: () => Promise<unknown>
  reserve: (slug: string, scheduledAt: Date, trigger: 'schedule' | 'manual') => Promise<boolean>
  save: (slug: string, scheduledAt: Date, rate: GoldExchangeRate) => Promise<number>
}

function goldRateSlot(at: number): number {
  return (
    Math.floor((at + KST_OFFSET_MS) / SCHEDULE_INTERVAL_MS) * SCHEDULE_INTERVAL_MS - KST_OFFSET_MS
  )
}

export function createGoldExchangeRateJob(
  { readListings, reserve, save }: GoldExchangeRateDependencies,
  now = Date.now
) {
  return defineJob({
    name: 'gold-exchange-rate',
    displayName: '골드 환산 시세',
    description: '패키지 판매 기간에 한국 시각 0시, 6시, 12시, 18시에 골드 환산 시세를 확인합니다.',
    schedule: '0 0,6,12,18 * * *',
    catchup: false,
    argsSchema: z.strictObject({}),
    delayMinutes: 1,
    neopleApi: null,
    async run(_args, { trigger }): Promise<JobRunSummary> {
      if (trigger !== 'schedule' && trigger !== 'manual') {
        throw new Error('골드 환산 시세는 보충 실행을 지원하지 않습니다.')
      }

      const began = now()
      const slot = goldRateSlot(began)
      const windowMs = trigger === 'manual' ? SCHEDULE_INTERVAL_MS : SCHEDULE_WINDOW_MS
      const cutoff = Math.min(slot + windowMs, SALE_END)
      if (began < SALE_START || began >= cutoff) {
        return { updated: 0 }
      }

      const scheduledAt = new Date(slot)
      if (!(await reserve(AWAKENING.slug, scheduledAt, trigger))) {
        return { updated: 0 }
      }

      const requestingAt = now()
      if (requestingAt < slot || requestingAt >= cutoff) {
        return { updated: 0 }
      }

      const listings = await readListings()
      const checkedAt = now()
      if (checkedAt < slot || checkedAt >= SALE_END) {
        return { updated: 0 }
      }

      const rate = summarizeGoldExchangeRates(listings, checkedAt)
      if (rate === null) {
        return { updated: 0 }
      }

      const updated = await save(AWAKENING.slug, scheduledAt, rate)

      return { updated, sampleCount: rate.sampleCount }
    }
  })
}
