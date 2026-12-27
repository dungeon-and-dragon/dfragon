import { type NeopleAuctionSoldRow, type NeopleClient, NeopleRequestFailure } from '@dfragon/neople'
import { median } from 'remeda'
import type {
  FetchAuctionMarketPrices,
  ListingPrice,
  RecentSalePrice
} from '#application/auction-prices/ports.js'
import { parseSeoulTime } from '#domain/seoul-time.js'

const LISTING_LIMIT = 400
const SALES_LIMIT = 100
const SAMPLE_LIMIT = 30
const SALES_WINDOW_MS = 7 * 24 * 60 * 60 * 1000
const SOLD_MINUTE_PATTERN = 'yyyy-MM-dd HH:mm'
const SOLD_SECOND_PATTERN = 'yyyy-MM-dd HH:mm:ss'

function priceFailure(error: unknown) {
  if (!(error instanceof NeopleRequestFailure)) {
    throw error
  }

  if (error.invalidResponse) {
    return { status: 'invalid_response' } as const
  }

  return { status: 'temporary_failure' } as const
}

function recentSalePrice(rows: readonly NeopleAuctionSoldRow[], now: number): RecentSalePrice {
  const sales = []

  for (const row of rows) {
    const format =
      row.soldDate.length === SOLD_MINUTE_PATTERN.length ? SOLD_MINUTE_PATTERN : SOLD_SECOND_PATTERN
    const soldAt = parseSeoulTime(row.soldDate, format)

    if (soldAt === null) {
      return { status: 'invalid_response' }
    }

    const age = now - soldAt.getTime()

    if (age >= 0 && age <= SALES_WINDOW_MS) {
      sales.push({ soldAt, unitPrice: row.unitPrice })
    }
  }

  const sample = sales
    .sort((a, b) => b.soldAt.getTime() - a.soldAt.getTime())
    .slice(0, SAMPLE_LIMIT)

  const medianUnitPrice = median(sample.map((sale) => sale.unitPrice))

  if (medianUnitPrice === undefined) {
    return { status: 'no_sales' }
  }

  const sampleCount = sample.length
  const lastSoldAt = sample[0].soldAt

  return { status: 'ok', medianUnitPrice, sampleCount, lastSoldAt }
}

export function createNeopleAuctionMarketPrices(
  neople: Pick<NeopleClient, 'auctionByItemId' | 'auctionSold'>,
  now: () => number = Date.now
): FetchAuctionMarketPrices {
  async function fetchListing(itemId: string): Promise<ListingPrice> {
    const { rows } = await neople.auctionByItemId({
      itemId,
      sort: 'unitPrice:asc',
      limit: LISTING_LIMIT
    })

    if (rows.length === 0) {
      return { status: 'no_listing' }
    }

    const unitPrice = Math.min(...rows.map((row) => row.unitPrice))

    return { status: 'ok', unitPrice }
  }

  async function fetchSales(itemId: string): Promise<RecentSalePrice> {
    const { rows } = await neople.auctionSold({ itemId, limit: SALES_LIMIT })

    return recentSalePrice(rows, now())
  }

  return async (itemId) => {
    const [listing, sales] = await Promise.all([
      fetchListing(itemId).catch(priceFailure),
      fetchSales(itemId).catch(priceFailure)
    ])

    return { listing, sales }
  }
}
