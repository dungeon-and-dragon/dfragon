import { AWAKENING } from '@dfragon/lib/package-analysis'
import type { MarketSnapshot } from '@dfragon/lib/package-analysis'
import { queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import type { PackageArticle } from '#entities/blog'
import { SearchHttpFailure } from '#shared/api/api-error'
import { API_BASE_URL, dfragonHttp } from '#shared/api/dfragon-api'
import { createJsonRequest } from '#shared/api/json-request'

const request = createJsonRequest(dfragonHttp, API_BASE_URL)
const unavailable = z.object({ status: z.literal('unavailable'), checkedAt: z.null() })
const checkedAt = z.iso.datetime()
const quoted = z.enum(['ok', 'stale'])
const itemPrices = z.object({
  listing: z.union([
    z.object({ status: quoted, checkedAt, unitPrice: z.int().positive() }),
    z.object({ status: z.literal('no_listing'), checkedAt }),
    unavailable
  ]),
  sales: z.union([
    z.object({ status: quoted, checkedAt, medianUnitPrice: z.number().positive().multipleOf(0.5) }),
    z.object({ status: z.literal('no_sales'), checkedAt }),
    unavailable
  ])
})

export async function fetchPackagePrices(slug: string, { revision, market }: PackageArticle) {
  const schema = z.object({
    slug: z.literal(slug),
    revision: z.literal(revision),
    prices: z.record(z.string(), itemPrices)
  })

  const response = await request('/blog/packages/' + encodeURIComponent(slug) + '/prices', schema, {
    searchParams: { revision }
  }).catch((error: unknown) => {
    if (error instanceof SearchHttpFailure) {
      return null
    }

    throw error
  })

  if (!response) {
    return null
  }

  const prices: Record<string, MarketSnapshot['prices'][string]> = {}
  const listings: Record<string, number> = {}
  const times: number[] = []
  let complete = true

  for (const { marketId } of market) {
    const quote = response.prices[marketId]
    const listing = quote?.listing
    const sales = quote?.sales

    if (listing?.status === 'ok') {
      listings[marketId] = listing.unitPrice
      times.push(Date.parse(listing.checkedAt))
    } else {
      complete = false
    }

    if (sales?.status === 'unavailable' || sales?.status === 'stale') {
      complete = false
    }

    const lowestListingGold = listings[marketId] ?? null
    const recentSaleGold = sales?.status === 'ok' ? sales.medianUnitPrice : null
    prices[marketId] = { lowestListingGold, recentSaleGold }
  }

  if (times.length === 0) {
    return null
  }

  const fetchedAt = new Date(Math.min(...times)).toISOString()

  return { snapshot: { prices, fetchedAt }, listings, complete }
}

const snapshotSchema = z.object({
  slug: z.literal(AWAKENING.slug),
  revision: z.literal(AWAKENING.revision),
  goldRate: z
    .object({ wonPerMillionGold: z.int().positive().max(99_999) })
    .nullable()
    .catch(null),
  quotes: z.array(
    z.object({
      marketId: z.string(),
      checkedAt,
      kind: z.enum(['listing', 'sales']),
      gold: z.number().positive().multipleOf(0.5).nullable()
    })
  )
})

const SSR_SNAPSHOT_TIMEOUT_MS = 1_500

export const packageSnapshotQuery = queryOptions({
  queryKey: ['blog', 'package-snapshot', AWAKENING.slug, AWAKENING.revision],
  queryFn: ({ signal }) =>
    request('/blog/packages/' + AWAKENING.slug + '/snapshot', snapshotSchema, {
      searchParams: { revision: AWAKENING.revision },
      signal,
      timeout: typeof window === 'undefined' ? SSR_SNAPSHOT_TIMEOUT_MS : undefined
    }),
  staleTime: 30_000,
  retry: false
})

const historyValueSchema = z.union([z.number().positive(), z.null(), z.literal('missing')])

const historySeriesSchema = z.object({
  listing: z.array(historyValueSchema),
  sales: z.array(historyValueSchema)
})

const historySchema = z.object({
  slug: z.literal(AWAKENING.slug),
  revision: z.literal(AWAKENING.revision),
  observedFrom: checkedAt.nullable(),
  ended: z.boolean(),
  scheduledAt: z.array(checkedAt),
  items: z.record(z.string(), historySeriesSchema)
})

export type PackageHistoryValue = z.infer<typeof historyValueSchema>
export type PackageMarketHistory = z.infer<typeof historySchema>

export const packageHistoryQuery = queryOptions({
  queryKey: ['blog', 'package-history', AWAKENING.slug, AWAKENING.revision],
  queryFn: ({ signal }) =>
    request('/blog/packages/' + AWAKENING.slug + '/history', historySchema, {
      searchParams: { revision: AWAKENING.revision },
      signal,
      timeout: typeof window === 'undefined' ? SSR_SNAPSHOT_TIMEOUT_MS : undefined
    }),
  staleTime: 30_000,
  retry: false
})
